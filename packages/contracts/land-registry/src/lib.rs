#![no_std]

pub mod errors;
pub mod types;

use errors::RegistryError;
use types::{
    CertifiedCopyGrant, CopyClaimed, CopyIssued, DataKey, DeedAttested, DeedRegistered,
    DeedRevoked, DeedStatus, GrantKind, GrantRevoked, GrantState, LandDeed, NotaryProfile,
    NotaryUpdated, VerificationResult,
};

use soroban_sdk::{contract, contractimpl, panic_with_error, Address, Bytes, BytesN, Env, String};

const MIN_LIFETIME: u64 = 3600; // 1 hour
const MAX_LIFETIME: u64 = 90 * 86400; // 90 days
const MAX_CID_LEN: u32 = 128;
const MAX_SHORT_TEXT_LEN: u32 = 64;
const MAX_DOC_KEY_BYTES: u32 = 160;
const MAX_NOTE_BYTES: u32 = 512;

// Storage TTL policies (~30d instance, ~95d persistent > MAX_LIFETIME)
const INSTANCE_BUMP_AMOUNT: u32 = 30 * 86400 / 5;
const INSTANCE_LIFETIME_THRESHOLD: u32 = 7 * 86400 / 5;
const PERSISTENT_BUMP_AMOUNT: u32 = 95 * 86400 / 5;
const PERSISTENT_LIFETIME_THRESHOLD: u32 = 30 * 86400 / 5;

#[contract]
pub struct LandDeedVault;

#[contractimpl]
impl LandDeedVault {
    /// Atomic CAP-0058 constructor called at deployment time.
    pub fn __constructor(env: Env, admin: Address, relayer: Address) {
        if let Err(err) = Self::init_internal(&env, admin, relayer) {
            panic_with_error!(&env, err);
        }
    }

    fn init_internal(env: &Env, admin: Address, relayer: Address) -> Result<(), RegistryError> {
        if env.storage().instance().has(&DataKey::Admin) {
            return Err(RegistryError::AlreadyInitialized);
        }
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::Relayer, &relayer);
        env.storage().instance().set(&DataKey::NextDeedId, &1u64);
        env.storage().instance().set(&DataKey::NextGrantId, &1u64);
        env.storage().instance().set(&DataKey::IsPaused, &false);
        env.storage()
            .instance()
            .extend_ttl(INSTANCE_LIFETIME_THRESHOLD, INSTANCE_BUMP_AMOUNT);
        Ok(())
    }

    fn bump_instance(env: &Env) {
        env.storage()
            .instance()
            .extend_ttl(INSTANCE_LIFETIME_THRESHOLD, INSTANCE_BUMP_AMOUNT);
    }

    fn bump_persistent(env: &Env, key: &DataKey) {
        env.storage().persistent().extend_ttl(
            key,
            PERSISTENT_LIFETIME_THRESHOLD,
            PERSISTENT_BUMP_AMOUNT,
        );
    }

    fn require_admin(env: &Env) -> Result<Address, RegistryError> {
        let admin: Address = env
            .storage()
            .instance()
            .get(&DataKey::Admin)
            .ok_or(RegistryError::NotInitialized)?;
        admin.require_auth();
        Ok(admin)
    }

    fn is_paused_internal(env: &Env) -> bool {
        env.storage()
            .instance()
            .get(&DataKey::IsPaused)
            .unwrap_or(false)
    }

    /// Registers or revokes an accredited notary / land registry attester.
    pub fn set_notary(
        env: Env,
        notary: Address,
        active: bool,
        jurisdiction: String,
        license_ref: String,
    ) -> Result<(), RegistryError> {
        Self::require_admin(&env)?;
        if jurisdiction.len() > MAX_SHORT_TEXT_LEN || license_ref.len() > MAX_SHORT_TEXT_LEN {
            return Err(RegistryError::FieldTooLong);
        }

        let key = DataKey::Notary(notary.clone());
        let profile = NotaryProfile {
            active,
            jurisdiction,
            license_ref,
        };
        env.storage().persistent().set(&key, &profile);
        Self::bump_persistent(&env, &key);
        Self::bump_instance(&env);

        NotaryUpdated { notary, active }.publish(&env);
        Ok(())
    }

    /// Anchors a land title / real estate certificate on Soroban with its SHA-256 document hash
    /// and client-side AES-256-GCM encrypted IPFS/blob CID. Optionally binds a fractional SEP-41 SAC.
    #[allow(clippy::too_many_arguments)]
    pub fn register_deed(
        env: Env,
        owner: Address,
        parcel_hash: BytesN<32>,
        doc_hash: BytesN<32>,
        encrypted_cid: String,
        jurisdiction: String,
        parcel_ref: String,
        area_sqm: u64,
        sac_token: Option<Address>,
    ) -> Result<u64, RegistryError> {
        owner.require_auth();
        if Self::is_paused_internal(&env) {
            return Err(RegistryError::Paused);
        }
        if area_sqm == 0 {
            return Err(RegistryError::InvalidArea);
        }
        if encrypted_cid.len() == 0
            || encrypted_cid.len() > MAX_CID_LEN
            || jurisdiction.len() == 0
            || jurisdiction.len() > MAX_SHORT_TEXT_LEN
            || parcel_ref.len() == 0
            || parcel_ref.len() > MAX_SHORT_TEXT_LEN
        {
            return Err(RegistryError::FieldTooLong);
        }

        let parcel_key = DataKey::DeedByParcel(parcel_hash.clone());
        if let Some(existing_id) = env.storage().persistent().get::<DataKey, u64>(&parcel_key) {
            if let Some(existing) = env
                .storage()
                .persistent()
                .get::<DataKey, LandDeed>(&DataKey::Deed(existing_id))
            {
                if existing.status != DeedStatus::Revoked {
                    return Err(RegistryError::ParcelAlreadyRegistered);
                }
            }
        }

        let deed_id: u64 = env
            .storage()
            .instance()
            .get(&DataKey::NextDeedId)
            .unwrap_or(1);
        env.storage()
            .instance()
            .set(&DataKey::NextDeedId, &(deed_id + 1));

        let deed = LandDeed {
            deed_id,
            owner: owner.clone(),
            parcel_hash: parcel_hash.clone(),
            doc_hash: doc_hash.clone(),
            encrypted_cid,
            jurisdiction,
            parcel_ref,
            area_sqm,
            sac_token,
            status: DeedStatus::Draft,
            notary: None,
            attested_at: 0,
            created_at: env.ledger().timestamp(),
        };

        let deed_key = DataKey::Deed(deed_id);
        env.storage().persistent().set(&deed_key, &deed);
        Self::bump_persistent(&env, &deed_key);

        env.storage().persistent().set(&parcel_key, &deed_id);
        Self::bump_persistent(&env, &parcel_key);
        Self::bump_instance(&env);

        DeedRegistered {
            deed_id,
            owner,
            parcel_hash,
            doc_hash,
        }
        .publish(&env);

        Ok(deed_id)
    }

    /// Co-signs and attests a registered land deed as an active accredited notary.
    pub fn attest_deed(env: Env, notary: Address, deed_id: u64) -> Result<(), RegistryError> {
        notary.require_auth();
        if Self::is_paused_internal(&env) {
            return Err(RegistryError::Paused);
        }

        let notary_key = DataKey::Notary(notary.clone());
        let profile: NotaryProfile = env
            .storage()
            .persistent()
            .get(&notary_key)
            .ok_or(RegistryError::NotActiveNotary)?;
        if !profile.active {
            return Err(RegistryError::NotActiveNotary);
        }

        let deed_key = DataKey::Deed(deed_id);
        let mut deed: LandDeed = env
            .storage()
            .persistent()
            .get(&deed_key)
            .ok_or(RegistryError::DeedNotFound)?;
        if deed.status == DeedStatus::Revoked {
            return Err(RegistryError::DeedRevoked);
        }
        if deed.status == DeedStatus::Attested {
            return Err(RegistryError::DeedAlreadyAttested);
        }

        let now = env.ledger().timestamp();
        deed.status = DeedStatus::Attested;
        deed.notary = Some(notary.clone());
        deed.attested_at = now;

        env.storage().persistent().set(&deed_key, &deed);
        Self::bump_persistent(&env, &deed_key);
        Self::bump_persistent(&env, &notary_key);
        Self::bump_instance(&env);

        DeedAttested {
            deed_id,
            notary,
            attested_at: now,
        }
        .publish(&env);

        Ok(())
    }

    /// Revokes a deed (callable by the deed owner or the attesting notary/admin).
    pub fn revoke_deed(env: Env, actor: Address, deed_id: u64) -> Result<(), RegistryError> {
        actor.require_auth();

        let deed_key = DataKey::Deed(deed_id);
        let mut deed: LandDeed = env
            .storage()
            .persistent()
            .get(&deed_key)
            .ok_or(RegistryError::DeedNotFound)?;

        let admin: Address = env
            .storage()
            .instance()
            .get(&DataKey::Admin)
            .ok_or(RegistryError::NotInitialized)?;
        let is_owner = actor == deed.owner;
        let is_notary = deed.notary.as_ref() == Some(&actor);
        if !is_owner && !is_notary && actor != admin {
            return Err(RegistryError::Unauthorized);
        }

        deed.status = DeedStatus::Revoked;
        env.storage().persistent().set(&deed_key, &deed);
        Self::bump_persistent(&env, &deed_key);
        Self::bump_instance(&env);

        DeedRevoked { deed_id, actor }.publish(&env);
        Ok(())
    }

    /// Issues a cryptographic bearer-link grant for either a Certified Copy or a Title Transfer.
    /// The recipient receives `/d/stellar/<grant_id>#<claim_secret>`, unwraps `sealed_doc_key`,
    /// decrypts the IPFS ciphertext locally, and verifies `sha256(pdf) == deed.doc_hash`.
    #[allow(clippy::too_many_arguments)]
    pub fn issue_certified_copy(
        env: Env,
        issuer: Address,
        deed_id: u64,
        grant_kind: GrantKind,
        claim_key: BytesN<32>,
        expiry: u64,
        sealed_doc_key: Bytes,
        sealed_note: Bytes,
        key_proof: BytesN<64>,
    ) -> Result<u64, RegistryError> {
        issuer.require_auth();
        if Self::is_paused_internal(&env) {
            return Err(RegistryError::Paused);
        }

        let deed_key = DataKey::Deed(deed_id);
        let deed: LandDeed = env
            .storage()
            .persistent()
            .get(&deed_key)
            .ok_or(RegistryError::DeedNotFound)?;
        if deed.status == DeedStatus::Revoked {
            return Err(RegistryError::DeedRevoked);
        }

        // TitleTransfer requires the current owner; CertifiedCopy allows owner or active notary
        let is_owner = issuer == deed.owner;
        let is_active_notary = env
            .storage()
            .persistent()
            .get::<DataKey, NotaryProfile>(&DataKey::Notary(issuer.clone()))
            .map(|p| p.active)
            .unwrap_or(false);

        match grant_kind {
            GrantKind::TitleTransfer => {
                if !is_owner {
                    return Err(RegistryError::Unauthorized);
                }
            }
            GrantKind::CertifiedCopy => {
                if !is_owner && !is_active_notary {
                    return Err(RegistryError::Unauthorized);
                }
            }
        }

        if sealed_doc_key.len() == 0
            || sealed_doc_key.len() > MAX_DOC_KEY_BYTES
            || sealed_note.len() > MAX_NOTE_BYTES
        {
            return Err(RegistryError::FieldTooLong);
        }

        let now = env.ledger().timestamp();
        if expiry < now + MIN_LIFETIME || expiry > now + MAX_LIFETIME {
            return Err(RegistryError::ExpiryOutOfRange);
        }

        let used_key = DataKey::ClaimKeyUsed(claim_key.clone());
        if env.storage().persistent().has(&used_key) {
            return Err(RegistryError::ClaimKeyAlreadyUsed);
        }

        // Verify domain-separated key_proof: sha256("viapp:deed:register:" + network_id + contract_id + issuer)
        let mut msg = Bytes::new(&env);
        msg.append(&Bytes::from_slice(&env, b"viapp:deed:register:"));
        msg.append(&env.ledger().network_id().into());
        msg.append(&env.current_contract_address().to_string().to_bytes());
        msg.append(&issuer.to_string().to_bytes());
        let register_digest: BytesN<32> = env.crypto().sha256(&msg).into();
        env.crypto()
            .ed25519_verify(&claim_key, &register_digest.into(), &key_proof);

        let grant_id: u64 = env
            .storage()
            .instance()
            .get(&DataKey::NextGrantId)
            .unwrap_or(1);
        env.storage()
            .instance()
            .set(&DataKey::NextGrantId, &(grant_id + 1));

        env.storage().persistent().set(&used_key, &true);
        Self::bump_persistent(&env, &used_key);

        let grant = CertifiedCopyGrant {
            grant_id,
            deed_id,
            issuer: issuer.clone(),
            grant_kind,
            claim_key,
            sealed_doc_key,
            sealed_note,
            expiry,
            state: GrantState::Open,
            claimed_by: None,
            claimed_at: 0,
        };

        let grant_key = DataKey::Grant(grant_id);
        env.storage().persistent().set(&grant_key, &grant);
        Self::bump_persistent(&env, &grant_key);
        Self::bump_persistent(&env, &deed_key);
        Self::bump_instance(&env);

        CopyIssued {
            grant_id,
            deed_id,
            issuer,
            grant_kind,
        }
        .publish(&env);

        Ok(grant_id)
    }

    /// Gasless relayer-sponsored claim for a Certified Copy or Title Transfer grant.
    /// The Ed25519 signature binds `(network_id, contract_id, grant_id, recipient)` so a relayer
    /// can never redirect a certificate or title transfer.
    pub fn claim_certified_copy(
        env: Env,
        grant_id: u64,
        recipient: Address,
        signature: BytesN<64>,
    ) -> Result<(), RegistryError> {
        let relayer: Address = env
            .storage()
            .instance()
            .get(&DataKey::Relayer)
            .ok_or(RegistryError::NotInitialized)?;
        relayer.require_auth();

        if Self::is_paused_internal(&env) {
            return Err(RegistryError::Paused);
        }
        if recipient == env.current_contract_address() {
            return Err(RegistryError::BadRecipient);
        }

        let grant_key = DataKey::Grant(grant_id);
        let mut grant: CertifiedCopyGrant = env
            .storage()
            .persistent()
            .get(&grant_key)
            .ok_or(RegistryError::GrantNotFound)?;
        if grant.state != GrantState::Open {
            return Err(RegistryError::GrantNotOpen);
        }

        let now = env.ledger().timestamp();
        if now >= grant.expiry {
            return Err(RegistryError::GrantExpired);
        }

        let deed_key = DataKey::Deed(grant.deed_id);
        let mut deed: LandDeed = env
            .storage()
            .persistent()
            .get(&deed_key)
            .ok_or(RegistryError::DeedNotFound)?;
        if deed.status == DeedStatus::Revoked {
            return Err(RegistryError::DeedRevoked);
        }

        // Verify domain-separated claim signature:
        // sha256("viapp:deed:claim:" + network_id + contract_id + grant_id (8B BE) + recipient)
        let mut msg = Bytes::new(&env);
        msg.append(&Bytes::from_slice(&env, b"viapp:deed:claim:"));
        msg.append(&env.ledger().network_id().into());
        msg.append(&env.current_contract_address().to_string().to_bytes());
        msg.append(&Bytes::from_slice(&env, &grant_id.to_be_bytes()));
        msg.append(&recipient.to_string().to_bytes());
        let claim_digest: BytesN<32> = env.crypto().sha256(&msg).into();
        env.crypto()
            .ed25519_verify(&grant.claim_key, &claim_digest.into(), &signature);

        // State updates (CEI)
        grant.state = GrantState::Claimed;
        grant.claimed_by = Some(recipient.clone());
        grant.claimed_at = now;
        env.storage().persistent().set(&grant_key, &grant);
        Self::bump_persistent(&env, &grant_key);

        if grant.grant_kind == GrantKind::TitleTransfer {
            deed.owner = recipient.clone();
            env.storage().persistent().set(&deed_key, &deed);
            Self::bump_persistent(&env, &deed_key);
        }

        Self::bump_instance(&env);

        CopyClaimed {
            grant_id,
            deed_id: grant.deed_id,
            recipient,
            grant_kind: grant.grant_kind,
        }
        .publish(&env);

        Ok(())
    }

    /// Unpausable grant revocation by the original issuer while still Open.
    pub fn revoke_grant(env: Env, issuer: Address, grant_id: u64) -> Result<(), RegistryError> {
        issuer.require_auth();
        let grant_key = DataKey::Grant(grant_id);
        let mut grant: CertifiedCopyGrant = env
            .storage()
            .persistent()
            .get(&grant_key)
            .ok_or(RegistryError::GrantNotFound)?;
        if grant.issuer != issuer {
            return Err(RegistryError::Unauthorized);
        }
        if grant.state != GrantState::Open {
            return Err(RegistryError::GrantNotOpen);
        }

        grant.state = GrantState::Revoked;
        env.storage().persistent().set(&grant_key, &grant);
        Self::bump_persistent(&env, &grant_key);
        Self::bump_instance(&env);

        GrantRevoked { grant_id, issuer }.publish(&env);
        Ok(())
    }

    /// Public cryptographic verification of a document's SHA-256 hash against the on-chain deed.
    pub fn verify_document(
        env: Env,
        deed_id: u64,
        doc_hash: BytesN<32>,
    ) -> Result<VerificationResult, RegistryError> {
        let deed: LandDeed = env
            .storage()
            .persistent()
            .get(&DataKey::Deed(deed_id))
            .ok_or(RegistryError::DeedNotFound)?;
        Ok(VerificationResult {
            matches: deed.doc_hash == doc_hash && deed.status != DeedStatus::Revoked,
            status: deed.status,
            owner: deed.owner,
            notary: deed.notary,
            attested_at: deed.attested_at,
        })
    }

    // --- Read-only Views & Admin Controls ---

    pub fn get_deed(env: Env, deed_id: u64) -> Option<LandDeed> {
        env.storage().persistent().get(&DataKey::Deed(deed_id))
    }

    pub fn get_grant(env: Env, grant_id: u64) -> Option<CertifiedCopyGrant> {
        env.storage().persistent().get(&DataKey::Grant(grant_id))
    }

    pub fn get_notary(env: Env, notary: Address) -> Option<NotaryProfile> {
        env.storage().persistent().get(&DataKey::Notary(notary))
    }

    pub fn next_deed_id(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&DataKey::NextDeedId)
            .unwrap_or(1)
    }

    pub fn next_grant_id(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&DataKey::NextGrantId)
            .unwrap_or(1)
    }

    pub fn admin(env: Env) -> Option<Address> {
        env.storage().instance().get(&DataKey::Admin)
    }

    pub fn relayer(env: Env) -> Option<Address> {
        env.storage().instance().get(&DataKey::Relayer)
    }

    pub fn set_relayer(env: Env, new_relayer: Address) -> Result<(), RegistryError> {
        Self::require_admin(&env)?;
        env.storage().instance().set(&DataKey::Relayer, &new_relayer);
        Self::bump_instance(&env);
        Ok(())
    }

    pub fn pause(env: Env) -> Result<(), RegistryError> {
        Self::require_admin(&env)?;
        env.storage().instance().set(&DataKey::IsPaused, &true);
        Self::bump_instance(&env);
        Ok(())
    }

    pub fn unpause(env: Env) -> Result<(), RegistryError> {
        Self::require_admin(&env)?;
        env.storage().instance().set(&DataKey::IsPaused, &false);
        Self::bump_instance(&env);
        Ok(())
    }
}
