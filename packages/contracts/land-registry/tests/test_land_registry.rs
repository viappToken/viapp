#![cfg(test)]

use ed25519_dalek::{Signer, SigningKey};
use soroban_sdk::{
    testutils::{Address as _, AuthorizedFunction, AuthorizedInvocation, Events as _, Ledger},
    Address, Bytes, BytesN, Env, IntoVal, String, Symbol,
};
use viapp_land_registry::{
    errors::RegistryError,
    types::{DeedStatus, GrantKind, GrantState},
    LandDeedVault, LandDeedVaultClient,
};

fn gen_keypair(seed_byte: u8) -> ([u8; 32], SigningKey) {
    let sk = SigningKey::from_bytes(&[seed_byte; 32]);
    let pk = sk.verifying_key().to_bytes();
    (pk, sk)
}

fn sign_deed_register(
    env: &Env,
    contract_id: &Address,
    issuer: &Address,
    sk: &SigningKey,
) -> BytesN<64> {
    let mut msg = Bytes::new(env);
    msg.append(&Bytes::from_slice(env, b"viapp:deed:register:"));
    msg.append(&env.ledger().network_id().into());
    msg.append(&contract_id.to_string().to_bytes());
    msg.append(&issuer.to_string().to_bytes());
    let digest: BytesN<32> = env.crypto().sha256(&msg).into();
    let mut arr = [0u8; 32];
    digest.copy_into_slice(&mut arr);
    BytesN::from_array(env, &sk.sign(&arr).to_bytes())
}

fn sign_deed_claim(
    env: &Env,
    contract_id: &Address,
    grant_id: u64,
    recipient: &Address,
    sk: &SigningKey,
) -> BytesN<64> {
    let mut msg = Bytes::new(env);
    msg.append(&Bytes::from_slice(env, b"viapp:deed:claim:"));
    msg.append(&env.ledger().network_id().into());
    msg.append(&contract_id.to_string().to_bytes());
    msg.append(&Bytes::from_slice(env, &grant_id.to_be_bytes()));
    msg.append(&recipient.to_string().to_bytes());
    let digest: BytesN<32> = env.crypto().sha256(&msg).into();
    let mut arr = [0u8; 32];
    digest.copy_into_slice(&mut arr);
    BytesN::from_array(env, &sk.sign(&arr).to_bytes())
}

#[test]
fn test_register_attest_issue_and_claim_certified_copy() {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_700_000_000);

    let admin = Address::generate(&env);
    let relayer = Address::generate(&env);
    let owner = Address::generate(&env);
    let notary = Address::generate(&env);
    let recipient = Address::generate(&env);
    let sac = Address::generate(&env);

    let contract_id = env.register(LandDeedVault, (&admin, &relayer));
    let client = LandDeedVaultClient::new(&env, &contract_id);

    // 1. Admin whitelists notary and verify exact auth tree
    client.set_notary(
        &notary,
        &true,
        &String::from_str(&env, "NG-LA"),
        &String::from_str(&env, "NOTARY-2026-001"),
    );
    assert_eq!(
        env.auths(),
        std::vec![(
            admin.clone(),
            AuthorizedInvocation {
                function: AuthorizedFunction::Contract((
                    contract_id.clone(),
                    Symbol::new(&env, "set_notary"),
                    (
                        notary.clone(),
                        true,
                        String::from_str(&env, "NG-LA"),
                        String::from_str(&env, "NOTARY-2026-001"),
                    )
                        .into_val(&env),
                )),
                sub_invocations: std::vec![],
            }
        )]
    );

    // 2. Owner registers land deed with SHA-256 doc hash, encrypted CID, and optional Real Estate SAC
    let parcel_hash = BytesN::from_array(&env, &[0x11; 32]);
    let doc_hash = BytesN::from_array(&env, &[0x22; 32]);
    let deed_id = client.register_deed(
        &owner,
        &parcel_hash,
        &doc_hash,
        &String::from_str(&env, "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi"),
        &String::from_str(&env, "NG-LA"),
        &String::from_str(&env, "PLOT-42-LEKKI-PHASE-1"),
        &650u64,
        &Some(sac.clone()),
    );
    assert_eq!(deed_id, 1);
    assert!(env.events().all().events().len() >= 1);

    // 3. Notary attests the deed
    client.attest_deed(&notary, &deed_id);
    let deed = client.get_deed(&deed_id).unwrap();
    assert_eq!(deed.status, DeedStatus::Attested);
    assert_eq!(deed.notary, Some(notary.clone()));
    assert_eq!(deed.sac_token, Some(sac));

    // 4. Verify document hash matches on-chain
    let check = client.verify_document(&deed_id, &doc_hash);
    assert!(check.matches);
    assert_eq!(check.status, DeedStatus::Attested);

    let wrong_hash = BytesN::from_array(&env, &[0x99; 32]);
    assert!(!client.verify_document(&deed_id, &wrong_hash).matches);

    // 5. Issue a Certified Copy bearer link
    let (pk, sk) = gen_keypair(7);
    let claim_key = BytesN::from_array(&env, &pk);
    let key_proof = sign_deed_register(&env, &contract_id, &owner, &sk);
    let expiry = 1_700_000_000 + 86400;
    let grant_id = client.issue_certified_copy(
        &owner,
        &deed_id,
        &GrantKind::CertifiedCopy,
        &claim_key,
        &expiry,
        &Bytes::from_slice(&env, &[0x01; 60]),
        &Bytes::from_slice(&env, b"Certified survey copy"),
        &key_proof,
    );
    assert_eq!(grant_id, 1);

    // 6. Gasless relayer claims certified copy for recipient (owner remains unchanged for CertifiedCopy)
    let sig = sign_deed_claim(&env, &contract_id, grant_id, &recipient, &sk);
    client.claim_certified_copy(&grant_id, &recipient, &sig);
    assert_eq!(env.auths()[0].0, relayer);

    let grant = client.get_grant(&grant_id).unwrap();
    assert_eq!(grant.state, GrantState::Claimed);
    assert_eq!(grant.claimed_by, Some(recipient.clone()));
    assert_eq!(client.get_deed(&deed_id).unwrap().owner, owner);
}

#[test]
fn test_title_transfer_updates_deed_owner() {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_700_000_000);

    let admin = Address::generate(&env);
    let relayer = Address::generate(&env);
    let seller = Address::generate(&env);
    let buyer = Address::generate(&env);

    let contract_id = env.register(LandDeedVault, (&admin, &relayer));
    let client = LandDeedVaultClient::new(&env, &contract_id);

    let deed_id = client.register_deed(
        &seller,
        &BytesN::from_array(&env, &[0x33; 32]),
        &BytesN::from_array(&env, &[0x44; 32]),
        &String::from_str(&env, "QmTestCidEncryptedDeed123"),
        &String::from_str(&env, "US-WY"),
        &String::from_str(&env, "PARCEL-9901"),
        &1200u64,
        &None,
    );

    let (pk, sk) = gen_keypair(12);
    let key_proof = sign_deed_register(&env, &contract_id, &seller, &sk);
    let grant_id = client.issue_certified_copy(
        &seller,
        &deed_id,
        &GrantKind::TitleTransfer,
        &BytesN::from_array(&env, &pk),
        &(1_700_000_000 + 86400),
        &Bytes::from_slice(&env, &[0x01; 60]),
        &Bytes::from_slice(&env, b"Title conveyance"),
        &key_proof,
    );

    let sig = sign_deed_claim(&env, &contract_id, grant_id, &buyer, &sk);
    client.claim_certified_copy(&grant_id, &buyer, &sig);

    assert_eq!(client.get_deed(&deed_id).unwrap().owner, buyer);
}

#[test]
fn test_security_guards_duplicate_parcel_unauth_notary_and_revocation() {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_700_000_000);

    let admin = Address::generate(&env);
    let relayer = Address::generate(&env);
    let owner = Address::generate(&env);
    let fake_notary = Address::generate(&env);

    let contract_id = env.register(LandDeedVault, (&admin, &relayer));
    let client = LandDeedVaultClient::new(&env, &contract_id);

    let parcel = BytesN::from_array(&env, &[0xAA; 32]);
    let doc = BytesN::from_array(&env, &[0xBB; 32]);

    let deed_id = client.register_deed(
        &owner,
        &parcel,
        &doc,
        &String::from_str(&env, "QmCid1"),
        &String::from_str(&env, "CH-ZH"),
        &String::from_str(&env, "ZH-007"),
        &500u64,
        &None,
    );

    // Duplicate parcel must fail
    let dup = client.try_register_deed(
        &owner,
        &parcel,
        &doc,
        &String::from_str(&env, "QmCid2"),
        &String::from_str(&env, "CH-ZH"),
        &String::from_str(&env, "ZH-007"),
        &500u64,
        &None,
    );
    assert_eq!(dup, Err(Ok(RegistryError::ParcelAlreadyRegistered)));

    // Unregistered notary cannot attest
    let bad_attest = client.try_attest_deed(&fake_notary, &deed_id);
    assert_eq!(bad_attest, Err(Ok(RegistryError::NotActiveNotary)));

    // Unpausable grant revocation works even when paused
    let (pk, sk) = gen_keypair(55);
    let key_proof = sign_deed_register(&env, &contract_id, &owner, &sk);
    let grant_id = client.issue_certified_copy(
        &owner,
        &deed_id,
        &GrantKind::CertifiedCopy,
        &BytesN::from_array(&env, &pk),
        &(1_700_000_000 + 86400),
        &Bytes::from_slice(&env, &[0x01; 60]),
        &Bytes::from_slice(&env, b"Revocable"),
        &key_proof,
    );
    client.pause();
    client.revoke_grant(&owner, &grant_id);
    assert_eq!(client.get_grant(&grant_id).unwrap().state, GrantState::Revoked);

    // Revoking deed invalidates verify_document
    client.revoke_deed(&owner, &deed_id);
    let v = client.verify_document(&deed_id, &doc);
    assert!(!v.matches);
    assert_eq!(v.status, DeedStatus::Revoked);
}
