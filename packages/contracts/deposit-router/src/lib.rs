#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token,
    Address, Bytes, BytesN, Env, Symbol,
};

const INSTANCE_TTL_THRESHOLD: u32 = 7 * 86_400 / 5;
const INSTANCE_TTL_EXTEND_TO: u32 = 30 * 86_400 / 5;
const PERSISTENT_TTL_THRESHOLD: u32 = 30 * 86_400 / 5;
const PERSISTENT_TTL_EXTEND_TO: u32 = 95 * 86_400 / 5;

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DepositRoute {
    pub muxed_id: u64,
    pub owner: Address,
    pub ticker: Symbol,
    pub destination_domain: u32,
    pub mint_recipient: BytesN<32>,
    pub min_usdc_stroops: i128,
    pub total_routed_stroops: i128,
    pub pending_stroops: i128,
    pub deposit_count: u32,
    pub active: bool,
    pub created_at: u64,
}

#[contracttype]
#[derive(Clone)]
pub enum RouterKey {
    Admin,
    Usdc,
    Settler,
    RouteCount,
    Route(u64),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum RouterError {
    NotAuthorized = 1,
    InvalidRecipient = 2,
    InvalidAmount = 3,
    RouteExists = 4,
    RouteNotFound = 5,
    RouteInactive = 6,
    InsufficientPending = 7,
    InvalidDomain = 8,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DepositRouteRegistered {
    #[topic]
    pub owner: Address,
    #[topic]
    pub ticker: Symbol,
    pub muxed_id: u64,
    pub destination_domain: u32,
    pub mint_recipient: BytesN<32>,
    pub min_usdc_stroops: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MuxedDepositRouted {
    #[topic]
    pub muxed_id: u64,
    #[topic]
    pub ticker: Symbol,
    pub depositor: Address,
    pub owner: Address,
    pub destination_domain: u32,
    pub mint_recipient: BytesN<32>,
    pub amount_stroops: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RoutedDepositSettled {
    #[topic]
    pub muxed_id: u64,
    pub recipient: Address,
    pub amount_stroops: i128,
}

/// Protocol 30 ("Bell") Muxed-Contract Auto-Gift & Auto-Buy Deposit Router:
/// "One contract, a million deposit addresses."
/// Every (owner, ticker, recipient, domain) tuple maps deterministically to a 64-bit muxed ID
/// that pairs with this contract's ID as a Protocol 30 muxed contract deposit address (`W...`).
#[contract]
pub struct ViAppDepositRouter;

impl ViAppDepositRouter {
    fn bump_instance(env: &Env) {
        env.storage()
            .instance()
            .extend_ttl(INSTANCE_TTL_THRESHOLD, INSTANCE_TTL_EXTEND_TO);
    }

    fn bump_persistent(env: &Env, key: &RouterKey) {
        env.storage()
            .persistent()
            .extend_ttl(key, PERSISTENT_TTL_THRESHOLD, PERSISTENT_TTL_EXTEND_TO);
    }

    fn derive_muxed_id(
        env: &Env,
        owner: &Address,
        ticker: &Symbol,
        destination_domain: u32,
        mint_recipient: &BytesN<32>,
        salt: u64,
    ) -> u64 {
        let mut payload = Bytes::new(env);
        payload.append(&Bytes::from_slice(env, b"viapp:p30:muxed:"));
        payload.append(&owner.to_string().to_bytes());
        payload.append(&Bytes::from_slice(env, &destination_domain.to_be_bytes()));
        payload.append(&Bytes::from_slice(env, &mint_recipient.to_array()));
        payload.append(&Bytes::from_slice(env, &salt.to_be_bytes()));
        let mut tbuf = [0u8; 32];
        let tbytes = ticker.to_val().get_payload().to_be_bytes();
        tbuf[0..8].copy_from_slice(&tbytes);
        payload.append(&Bytes::from_slice(env, &tbuf[0..8]));
        let digest: BytesN<32> = env.crypto().sha256(&payload).into();
        let arr = digest.to_array();
        let id = u64::from_be_bytes([
            arr[0], arr[1], arr[2], arr[3], arr[4], arr[5], arr[6], arr[7],
        ]);
        if id == 0 {
            1
        } else {
            id
        }
    }
}

#[contractimpl]
impl ViAppDepositRouter {
    /// Atomic CAP-0058 constructor binding admin, USDC SAC, and optional CCTP settler/executor.
    pub fn __constructor(env: Env, admin: Address, usdc: Address, settler: Address) {
        env.storage().instance().set(&RouterKey::Admin, &admin);
        env.storage().instance().set(&RouterKey::Usdc, &usdc);
        env.storage().instance().set(&RouterKey::Settler, &settler);
        env.storage().instance().set(&RouterKey::RouteCount, &0u64);
        Self::bump_instance(&env);
    }

    pub fn route_count(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&RouterKey::RouteCount)
            .unwrap_or(0)
    }

    /// Deterministically preview the 64-bit Protocol 30 muxed ID for any (owner, ticker, domain, recipient, salt).
    pub fn compute_muxed_id(
        env: Env,
        owner: Address,
        ticker: Symbol,
        destination_domain: u32,
        mint_recipient: BytesN<32>,
        salt: u64,
    ) -> u64 {
        Self::derive_muxed_id(&env, &owner, &ticker, destination_domain, &mint_recipient, salt)
    }

    /// Register a deterministic muxed deposit route for auto-buying / auto-gifting a specific stock ticker.
    pub fn register_route(
        env: Env,
        owner: Address,
        ticker: Symbol,
        destination_domain: u32,
        mint_recipient: BytesN<32>,
        min_usdc_stroops: i128,
        salt: u64,
    ) -> Result<u64, RouterError> {
        owner.require_auth();
        if destination_domain != 5 && destination_domain != 6 && destination_domain != 27 {
            return Err(RouterError::InvalidDomain);
        }
        if min_usdc_stroops <= 0 {
            return Err(RouterError::InvalidAmount);
        }
        let recip_bytes = mint_recipient.to_array();
        if recip_bytes.iter().all(|&b| b == 0) {
            return Err(RouterError::InvalidRecipient);
        }
        if destination_domain == 6 && recip_bytes[0..12].iter().any(|&b| b != 0) {
            return Err(RouterError::InvalidRecipient);
        }

        let muxed_id =
            Self::derive_muxed_id(&env, &owner, &ticker, destination_domain, &mint_recipient, salt);
        let key = RouterKey::Route(muxed_id);
        if env.storage().persistent().has(&key) {
            return Err(RouterError::RouteExists);
        }

        let route = DepositRoute {
            muxed_id,
            owner: owner.clone(),
            ticker: ticker.clone(),
            destination_domain,
            mint_recipient: mint_recipient.clone(),
            min_usdc_stroops,
            total_routed_stroops: 0,
            pending_stroops: 0,
            deposit_count: 0,
            active: true,
            created_at: env.ledger().timestamp(),
        };
        env.storage().persistent().set(&key, &route);
        Self::bump_persistent(&env, &key);

        let count = Self::route_count(env.clone()) + 1;
        env.storage().instance().set(&RouterKey::RouteCount, &count);
        Self::bump_instance(&env);

        DepositRouteRegistered {
            owner,
            ticker,
            muxed_id,
            destination_domain,
            mint_recipient,
            min_usdc_stroops,
        }
        .publish(&env);

        Ok(muxed_id)
    }

    pub fn get_route(env: Env, muxed_id: u64) -> Option<DepositRoute> {
        env.storage().persistent().get(&RouterKey::Route(muxed_id))
    }

    /// Route a USDC deposit addressed to `muxed_id` straight into the registered stock auto-buy/auto-gift queue.
    pub fn route_deposit(
        env: Env,
        depositor: Address,
        muxed_id: u64,
        amount_stroops: i128,
    ) -> Result<DepositRoute, RouterError> {
        // Outer-layer re-authorization before pulling tokens from depositor
        depositor.require_auth();
        let key = RouterKey::Route(muxed_id);
        let mut route: DepositRoute = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(RouterError::RouteNotFound)?;
        if !route.active {
            return Err(RouterError::RouteInactive);
        }
        if amount_stroops < route.min_usdc_stroops || amount_stroops <= 0 {
            return Err(RouterError::InvalidAmount);
        }

        let usdc: Address = env
            .storage()
            .instance()
            .get(&RouterKey::Usdc)
            .expect("usdc missing");
        let me = env.current_contract_address();
        let client = token::Client::new(&env, &usdc);
        let before = client.balance(&me);
        client.transfer(&depositor, &me, &amount_stroops);
        let after = client.balance(&me);
        let received = after - before;
        if received <= 0 {
            return Err(RouterError::InvalidAmount);
        }

        route.total_routed_stroops += received;
        route.pending_stroops += received;
        route.deposit_count += 1;
        env.storage().persistent().set(&key, &route);
        Self::bump_persistent(&env, &key);
        Self::bump_instance(&env);

        MuxedDepositRouted {
            muxed_id,
            ticker: route.ticker.clone(),
            depositor,
            owner: route.owner.clone(),
            destination_domain: route.destination_domain,
            mint_recipient: route.mint_recipient.clone(),
            amount_stroops: received,
        }
        .publish(&env);

        Ok(route)
    }

    /// Owner or authorized settler withdraws pending routed USDC to execute/settle the stock purchase or refund.
    pub fn settle_routed(
        env: Env,
        caller: Address,
        muxed_id: u64,
        amount_stroops: i128,
        recipient: Address,
    ) -> Result<i128, RouterError> {
        caller.require_auth();
        let key = RouterKey::Route(muxed_id);
        let mut route: DepositRoute = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(RouterError::RouteNotFound)?;
        let settler: Address = env
            .storage()
            .instance()
            .get(&RouterKey::Settler)
            .expect("settler missing");
        if caller != route.owner && caller != settler {
            return Err(RouterError::NotAuthorized);
        }
        if amount_stroops <= 0 || amount_stroops > route.pending_stroops {
            return Err(RouterError::InsufficientPending);
        }

        route.pending_stroops -= amount_stroops;
        env.storage().persistent().set(&key, &route);
        Self::bump_persistent(&env, &key);
        Self::bump_instance(&env);

        let usdc: Address = env
            .storage()
            .instance()
            .get(&RouterKey::Usdc)
            .expect("usdc missing");
        let me = env.current_contract_address();
        token::Client::new(&env, &usdc).transfer(&me, &recipient, &amount_stroops);

        RoutedDepositSettled {
            muxed_id,
            recipient,
            amount_stroops,
        }
        .publish(&env);

        Ok(route.pending_stroops)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use soroban_sdk::{symbol_short, testutils::Address as _, token::StellarAssetClient, Env};

    #[test]
    fn muxed_route_registration_deposit_and_settlement_with_auth_check() {
        let env = Env::default();
        env.mock_all_auths();

        let admin = Address::generate(&env);
        let owner = Address::generate(&env);
        let depositor = Address::generate(&env);
        let settler = Address::generate(&env);

        let usdc_admin = Address::generate(&env);
        let usdc_id = env.register_stellar_asset_contract_v2(usdc_admin.clone()).address();
        StellarAssetClient::new(&env, &usdc_id).mint(&depositor, &500_000_000i128);

        let router_id = env.register(ViAppDepositRouter, (&admin, &usdc_id, &settler));
        let client = ViAppDepositRouterClient::new(&env, &router_id);

        let mut evm_recip = [0u8; 32];
        evm_recip[31] = 0xAB;
        let recip = BytesN::from_array(&env, &evm_recip);
        let nvda = symbol_short!("NVDA");

        let predicted = client.compute_muxed_id(&owner, &nvda, &6u32, &recip, &1u64);
        let muxed_id = client.register_route(&owner, &nvda, &6u32, &recip, &10_000_000i128, &1u64);
        assert!(!env.auths().is_empty());
        assert_eq!(predicted, muxed_id);
        assert_eq!(client.route_count(), 1);

        let routed = client.route_deposit(&depositor, &muxed_id, &250_000_000i128);
        assert_eq!(routed.pending_stroops, 250_000_000);
        assert_eq!(routed.deposit_count, 1);

        let rem = client.settle_routed(&settler, &muxed_id, &250_000_000i128, &owner);
        assert_eq!(rem, 0);
        assert_eq!(token::Client::new(&env, &usdc_id).balance(&owner), 250_000_000);
    }
}
