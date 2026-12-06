use soroban_sdk::contracterror;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum RegistryError {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    Paused = 3,
    Unauthorized = 4,
    NotActiveNotary = 5,
    ParcelAlreadyRegistered = 6,
    DeedNotFound = 7,
    DeedRevoked = 8,
    DeedAlreadyAttested = 9,
    GrantNotFound = 10,
    GrantNotOpen = 11,
    GrantExpired = 12,
    ClaimKeyAlreadyUsed = 13,
    ExpiryOutOfRange = 14,
    FieldTooLong = 15,
    BadRecipient = 16,
    InvalidArea = 17,
}
