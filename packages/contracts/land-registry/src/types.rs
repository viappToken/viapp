use soroban_sdk::{contractevent, contracttype, Address, Bytes, BytesN, String};

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum DeedStatus {
    Draft = 1,
    Attested = 2,
    Revoked = 3,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum GrantKind {
    CertifiedCopy = 1,
    TitleTransfer = 2,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum GrantState {
    Open = 1,
    Claimed = 2,
    Revoked = 3,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct NotaryProfile {
    pub active: bool,
    pub jurisdiction: String,
    pub license_ref: String,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct LandDeed {
    pub deed_id: u64,
    pub owner: Address,
    pub parcel_hash: BytesN<32>,
    pub doc_hash: BytesN<32>,
    pub encrypted_cid: String,
    pub jurisdiction: String,
    pub parcel_ref: String,
    pub area_sqm: u64,
    pub sac_token: Option<Address>,
    pub status: DeedStatus,
    pub notary: Option<Address>,
    pub attested_at: u64,
    pub created_at: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CertifiedCopyGrant {
    pub grant_id: u64,
    pub deed_id: u64,
    pub issuer: Address,
    pub grant_kind: GrantKind,
    pub claim_key: BytesN<32>,
    pub sealed_doc_key: Bytes,
    pub sealed_note: Bytes,
    pub expiry: u64,
    pub state: GrantState,
    pub claimed_by: Option<Address>,
    pub claimed_at: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct VerificationResult {
    pub matches: bool,
    pub status: DeedStatus,
    pub owner: Address,
    pub notary: Option<Address>,
    pub attested_at: u64,
}

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Admin,
    Relayer,
    NextDeedId,
    NextGrantId,
    IsPaused,
    Notary(Address),
    Deed(u64),
    DeedByParcel(BytesN<32>),
    Grant(u64),
    ClaimKeyUsed(BytesN<32>),
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct NotaryUpdated {
    #[topic]
    pub notary: Address,
    pub active: bool,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DeedRegistered {
    #[topic]
    pub deed_id: u64,
    #[topic]
    pub owner: Address,
    pub parcel_hash: BytesN<32>,
    pub doc_hash: BytesN<32>,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DeedAttested {
    #[topic]
    pub deed_id: u64,
    #[topic]
    pub notary: Address,
    pub attested_at: u64,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DeedRevoked {
    #[topic]
    pub deed_id: u64,
    #[topic]
    pub actor: Address,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CopyIssued {
    #[topic]
    pub grant_id: u64,
    #[topic]
    pub deed_id: u64,
    pub issuer: Address,
    pub grant_kind: GrantKind,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CopyClaimed {
    #[topic]
    pub grant_id: u64,
    #[topic]
    pub deed_id: u64,
    pub recipient: Address,
    pub grant_kind: GrantKind,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct GrantRevoked {
    #[topic]
    pub grant_id: u64,
    #[topic]
    pub issuer: Address,
}
