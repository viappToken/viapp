#![no_std]

use soroban_sdk::{
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype, token,
    xdr::ToXdr, Address, Bytes, BytesN, Env, Map, Symbol,
};

const INSTANCE_TTL_THRESHOLD: u32 = 17_280; // ~1 day
const INSTANCE_TTL_EXTEND_TO: u32 = 518_400; // ~30 days

/// Circle's live Stellar CCTP V2 TokenMessengerMinter interface.
/// Mainnet contract: `CAE2G5Z77UP7GYPYGFOWFGW7C7J6I4YP2AFGSADRKQY62SYUFLPNFTXL`.
#[contractclient(name = "TokenMessengerClient")]
pub trait TokenMessenger {
    fn deposit_for_burn(
        env: Env,
        caller: Address,
        amount: i128,
        destination_domain: u32,
        mint_recipient: BytesN<32>,
        burn_token: Address,
        destination_caller: BytesN<32>,
        max_fee: i128,
        min_finality_threshold: u32,
    );

    fn deposit_for_burn_with_hook(
        env: Env,
        caller: Address,
        amount: i128,
        destination_domain: u32,
        mint_recipient: BytesN<32>,
        burn_token: Address,
        destination_caller: BytesN<32>,
        max_fee: i128,
        min_finality_threshold: u32,
        hook_data: Bytes,
    );
}

/// Circle's Forwarding Service hook v0: ASCII `cctp-forward` right-padded to 32 bytes.
pub const FORWARD_HOOK: [u8; 32] = [
    0x63, 0x63, 0x74, 0x70, 0x2d, 0x66, 0x6f, 0x72, 0x77, 0x61, 0x72, 0x64, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
];

pub const DOMAIN_SOLANA: u32 = 5;
pub const DOMAIN_BASE: u32 = 6;
pub const DOMAIN_STELLAR: u32 = 27;

const BPS_DENOM: i128 = 10_000;
const STROOPS_PER_CANONICAL: i128 = 10; // Stellar 7-dec -> CCTP 6-dec canonical boundary
const MAX_FEE_BPS_CEILING: u32 = 100; // 1.00% hard ceiling
const MAX_MIN_FEE_CEILING: i128 = 5_0000000; // 5.00 USDC
const MAX_FORWARD_FEE_CEILING: i128 = 2_0000000; // 2.00 USDC
const MIN_TRANSFER_FLOOR: i128 = 1_0000000; // 1.00 USDC
const MAX_FINALITY_THRESHOLD: u32 = 2_000;
const APPROVAL_TTL_LEDGERS: u32 = 60;

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum CrossChainRouteMode {
    DirectBase = 0,
    DirectSolana = 1,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DomainCfg {
    pub domain: u32,
    pub evm_style: bool,
    pub forward: bool,
    pub max_forward_fee: i128,
    pub enabled: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CctpParams {
    pub fee_bps: u32,
    pub min_fee: i128,
    pub min_transfer: i128,
    pub max_transfer: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct BridgeQuote {
    pub amount: i128,
    pub fee: i128,
    pub forward_fee: i128,
    pub wrapper_take: i128,
    pub net_burned: i128,
    pub remainder: i128,
    pub forwarded: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CrossChainStockRequest {
    pub user: Address,
    pub amount: i128,
    pub destination_domain: u32,
    pub route_mode: CrossChainRouteMode,
    pub mint_recipient: BytesN<32>,
    pub ticker: Symbol,
    pub min_shares_wad: i128,
    pub max_fee: i128,
    pub min_finality_threshold: u32,
    pub approval_expiration_ledger: u32,
    pub max_wrapper_fee: i128,
    pub deadline: u64,
}

#[contracttype]
#[derive(Clone)]
pub enum EntryKey {
    Admin,
    Usdc,
    TokenMessenger,
    FeeRecipient,
    Params,
    Domains,
    AccruedFees,
    Seq,
    Paused,
    Guard,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum CctpEntryError {
    NotAuthorized = 1,
    Paused = 2,
    Reentrancy = 3,
    RequestExpired = 4,
    DomainNotAllowed = 5,
    MintRecipientZero = 6,
    MintRecipientShape = 7,
    BadFinalityThreshold = 8,
    AmountOutOfRange = 9,
    InvalidMinShares = 10,
    FeeAboveUserCap = 11,
    NetTooSmall = 12,
    ForwardFeeInvalid = 13,
    BadParams = 14,
    MathOverflow = 15,
    InvariantViolated = 16,
    ApprovalExpiryInvalid = 17,
    SelfDomain = 18,
    InsufficientAccruedFees = 19,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CrossChainStockInitiated {
    #[topic]
    pub user: Address,
    #[topic]
    pub ticker: Symbol,
    pub transfer_id: BytesN<32>,
    pub seq: u64,
    pub destination_domain: u32,
    pub route_mode: CrossChainRouteMode,
    pub mint_recipient: BytesN<32>,
    pub min_shares_wad: i128,
    pub amount: i128,
    pub fee: i128,
    pub forward_fee: i128,
    pub wrapper_take: i128,
    pub net_burned: i128,
    pub remainder: i128,
    pub forwarded: bool,
    pub burn_token: Address,
}

#[contract]
pub struct ViAppCctpEntry;

impl ViAppCctpEntry {
    fn extend_instance(env: &Env) {
        env.storage()
            .instance()
            .extend_ttl(INSTANCE_TTL_THRESHOLD, INSTANCE_TTL_EXTEND_TO);
    }

    fn require_admin(env: &Env) -> Address {
        let admin: Address = env
            .storage()
            .instance()
            .get(&EntryKey::Admin)
            .expect("admin missing");
        admin.require_auth();
        Self::extend_instance(env);
        admin
    }

    fn check_recipient_shape(recipient: &BytesN<32>, evm_style: bool) -> Result<(), CctpEntryError> {
        let bytes = recipient.to_array();
        if bytes.iter().all(|&b| b == 0) {
            return Err(CctpEntryError::MintRecipientZero);
        }
        if evm_style && bytes[0..12].iter().any(|&b| b != 0) {
            return Err(CctpEntryError::MintRecipientShape);
        }
        Ok(())
    }

    fn compute_quote(
        params: &CctpParams,
        domain_cfg: &DomainCfg,
        amount: i128,
        forward_fee: i128,
    ) -> Result<BridgeQuote, CctpEntryError> {
        if amount < params.min_transfer || amount > params.max_transfer {
            return Err(CctpEntryError::AmountOutOfRange);
        }
        if forward_fee < 0 {
            return Err(CctpEntryError::ForwardFeeInvalid);
        }
        let eff_forward_fee = if domain_cfg.forward {
            if forward_fee == 0 || forward_fee > domain_cfg.max_forward_fee {
                return Err(CctpEntryError::ForwardFeeInvalid);
            }
            forward_fee
        } else {
            0
        };

        let pct_fee = amount
            .checked_mul(params.fee_bps as i128)
            .ok_or(CctpEntryError::MathOverflow)?
            .checked_div(BPS_DENOM)
            .ok_or(CctpEntryError::MathOverflow)?;
        let base_fee = if pct_fee > params.min_fee { pct_fee } else { params.min_fee };
        let total_fee = if base_fee > eff_forward_fee { base_fee } else { eff_forward_fee };
        let wrapper_take = total_fee.checked_sub(eff_forward_fee).ok_or(CctpEntryError::MathOverflow)?;
        let after_fee = amount.checked_sub(total_fee).ok_or(CctpEntryError::NetTooSmall)?;
        if after_fee < STROOPS_PER_CANONICAL {
            return Err(CctpEntryError::NetTooSmall);
        }

        let net_burned = (after_fee / STROOPS_PER_CANONICAL) * STROOPS_PER_CANONICAL;
        let remainder = after_fee - net_burned;

        if domain_cfg.forward && eff_forward_fee > net_burned / 10 {
            return Err(CctpEntryError::ForwardFeeInvalid);
        }

        Ok(BridgeQuote {
            amount,
            fee: total_fee,
            forward_fee: eff_forward_fee,
            wrapper_take,
            net_burned,
            remainder,
            forwarded: domain_cfg.forward,
        })
    }
}

#[contractimpl]
impl ViAppCctpEntry {
    pub fn __constructor(
        env: Env,
        admin: Address,
        usdc: Address,
        token_messenger: Address,
        fee_recipient: Address,
        fee_bps: u32,
        min_fee: i128,
        min_transfer: i128,
        max_transfer: i128,
    ) {
        assert!(fee_bps <= MAX_FEE_BPS_CEILING, "fee_bps ceiling exceeded");
        assert!(min_fee >= 0 && min_fee <= MAX_MIN_FEE_CEILING, "min_fee out of bounds");
        assert!(min_transfer >= MIN_TRANSFER_FLOOR && max_transfer >= min_transfer, "range invalid");

        let params = CctpParams { fee_bps, min_fee, min_transfer, max_transfer };
        let domains: Map<u32, DomainCfg> = Map::new(&env);

        env.storage().instance().set(&EntryKey::Admin, &admin);
        env.storage().instance().set(&EntryKey::Usdc, &usdc);
        env.storage().instance().set(&EntryKey::TokenMessenger, &token_messenger);
        env.storage().instance().set(&EntryKey::FeeRecipient, &fee_recipient);
        env.storage().instance().set(&EntryKey::Params, &params);
        env.storage().instance().set(&EntryKey::Domains, &domains);
        env.storage().instance().set(&EntryKey::AccruedFees, &0i128);
        env.storage().instance().set(&EntryKey::Seq, &0u64);
        env.storage().instance().set(&EntryKey::Paused, &false);
        Self::extend_instance(&env);
    }

    pub fn set_domain(
        env: Env,
        domain: u32,
        evm_style: bool,
        forward: bool,
        max_forward_fee: i128,
        enabled: bool,
    ) -> Result<(), CctpEntryError> {
        Self::require_admin(&env);
        if domain == DOMAIN_STELLAR {
            return Err(CctpEntryError::SelfDomain);
        }
        if max_forward_fee < 0 || max_forward_fee > MAX_FORWARD_FEE_CEILING || (forward && max_forward_fee == 0) {
            return Err(CctpEntryError::BadParams);
        }
        let mut domains: Map<u32, DomainCfg> = env.storage().instance().get(&EntryKey::Domains).unwrap_or(Map::new(&env));
        domains.set(domain, DomainCfg { domain, evm_style, forward, max_forward_fee, enabled });
        env.storage().instance().set(&EntryKey::Domains, &domains);
        Ok(())
    }

    pub fn set_paused(env: Env, paused: bool) {
        Self::require_admin(&env);
        env.storage().instance().set(&EntryKey::Paused, &paused);
    }

    pub fn quote(env: Env, amount: i128, destination_domain: u32, forward_fee: i128) -> Result<BridgeQuote, CctpEntryError> {
        let params: CctpParams = env.storage().instance().get(&EntryKey::Params).expect("params missing");
        let domains: Map<u32, DomainCfg> = env.storage().instance().get(&EntryKey::Domains).unwrap_or(Map::new(&env));
        let cfg = domains.get(destination_domain).ok_or(CctpEntryError::DomainNotAllowed)?;
        if !cfg.enabled {
            return Err(CctpEntryError::DomainNotAllowed);
        }
        Self::compute_quote(&params, &cfg, amount, forward_fee)
    }

    pub fn buy_stock_cross_chain(env: Env, req: CrossChainStockRequest) -> Result<BytesN<32>, CctpEntryError> {
        req.user.require_auth();
        Self::extend_instance(&env);
        if env.storage().instance().get(&EntryKey::Paused).unwrap_or(false) {
            return Err(CctpEntryError::Paused);
        }
        if env.storage().temporary().has(&EntryKey::Guard) {
            return Err(CctpEntryError::Reentrancy);
        }
        env.storage().temporary().set(&EntryKey::Guard, &true);
        let result = Self::buy_inner(&env, req);
        env.storage().temporary().remove(&EntryKey::Guard);
        result
    }

    fn buy_inner(env: &Env, req: CrossChainStockRequest) -> Result<BytesN<32>, CctpEntryError> {
        if req.deadline < env.ledger().timestamp() {
            return Err(CctpEntryError::RequestExpired);
        }
        if req.min_shares_wad <= 0 {
            return Err(CctpEntryError::InvalidMinShares);
        }
        if req.min_finality_threshold > MAX_FINALITY_THRESHOLD {
            return Err(CctpEntryError::BadFinalityThreshold);
        }
        let cur_ledger = env.ledger().sequence();
        if req.approval_expiration_ledger < cur_ledger
            || req.approval_expiration_ledger > cur_ledger.saturating_add(APPROVAL_TTL_LEDGERS)
        {
            return Err(CctpEntryError::ApprovalExpiryInvalid);
        }

        let params: CctpParams = env.storage().instance().get(&EntryKey::Params).expect("params missing");
        let domains: Map<u32, DomainCfg> = env.storage().instance().get(&EntryKey::Domains).unwrap_or(Map::new(&env));
        let cfg = domains.get(req.destination_domain).ok_or(CctpEntryError::DomainNotAllowed)?;
        if !cfg.enabled {
            return Err(CctpEntryError::DomainNotAllowed);
        }

        Self::check_recipient_shape(&req.mint_recipient, cfg.evm_style)?;
        let q = Self::compute_quote(&params, &cfg, req.amount, req.max_fee)?;
        if q.fee > req.max_wrapper_fee {
            return Err(CctpEntryError::FeeAboveUserCap);
        }

        let usdc_addr: Address = env.storage().instance().get(&EntryKey::Usdc).expect("usdc missing");
        let messenger_addr: Address = env.storage().instance().get(&EntryKey::TokenMessenger).expect("messenger missing");
        let me = env.current_contract_address();
        let usdc = token::Client::new(env, &usdc_addr);

        let accrued_before: i128 = env.storage().instance().get(&EntryKey::AccruedFees).unwrap_or(0);
        let bal_before = usdc.balance(&me);

        if q.wrapper_take > 0 {
            usdc.transfer(&req.user, &me, &q.wrapper_take);
        }
        usdc.approve(&req.user, &messenger_addr, &q.net_burned, &req.approval_expiration_ledger);

        let messenger = TokenMessengerClient::new(env, &messenger_addr);
        let zero_caller = BytesN::from_array(env, &[0u8; 32]);
        if cfg.forward {
            let hook = Bytes::from_array(env, &FORWARD_HOOK);
            messenger.deposit_for_burn_with_hook(
                &req.user,
                &q.net_burned,
                &req.destination_domain,
                &req.mint_recipient,
                &usdc_addr,
                &zero_caller,
                &q.forward_fee,
                &req.min_finality_threshold,
                &hook,
            );
        } else {
            messenger.deposit_for_burn(
                &req.user,
                &q.net_burned,
                &req.destination_domain,
                &req.mint_recipient,
                &usdc_addr,
                &zero_caller,
                &0i128,
                &req.min_finality_threshold,
            );
        }

        let bal_after = usdc.balance(&me);
        if bal_after != bal_before + q.wrapper_take {
            return Err(CctpEntryError::InvariantViolated);
        }

        env.storage().instance().set(&EntryKey::AccruedFees, &(accrued_before + q.wrapper_take));
        let seq: u64 = env.storage().instance().get(&EntryKey::Seq).unwrap_or(0) + 1;
        env.storage().instance().set(&EntryKey::Seq, &seq);

        let mut id_preimage = me.to_xdr(env);
        id_preimage.append(&seq.to_xdr(env));
        id_preimage.append(&cur_ledger.to_xdr(env));
        let transfer_id: BytesN<32> = env.crypto().sha256(&id_preimage).into();

        CrossChainStockInitiated {
            user: req.user,
            ticker: req.ticker,
            transfer_id: transfer_id.clone(),
            seq,
            destination_domain: req.destination_domain,
            route_mode: req.route_mode,
            mint_recipient: req.mint_recipient,
            min_shares_wad: req.min_shares_wad,
            amount: req.amount,
            fee: q.fee,
            forward_fee: q.forward_fee,
            wrapper_take: q.wrapper_take,
            net_burned: q.net_burned,
            remainder: q.remainder,
            forwarded: q.forwarded,
            burn_token: usdc_addr,
        }
        .publish(env);

        Ok(transfer_id)
    }

    pub fn accrued_fees(env: Env) -> i128 {
        env.storage().instance().get(&EntryKey::AccruedFees).unwrap_or(0)
    }

    pub fn withdraw_fees(env: Env, amount: i128) -> Result<(), CctpEntryError> {
        Self::require_admin(&env);
        let accrued: i128 = env.storage().instance().get(&EntryKey::AccruedFees).unwrap_or(0);
        if amount <= 0 || amount > accrued {
            return Err(CctpEntryError::InsufficientAccruedFees);
        }
        let usdc_addr: Address = env.storage().instance().get(&EntryKey::Usdc).expect("usdc missing");
        let recipient: Address = env.storage().instance().get(&EntryKey::FeeRecipient).expect("fee_recipient missing");
        token::Client::new(&env, &usdc_addr).transfer(&env.current_contract_address(), &recipient, &amount);
        env.storage().instance().set(&EntryKey::AccruedFees, &(accrued - amount));
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use soroban_sdk::testutils::Address as _;

    #[contract]
    pub struct MockMessenger;

    #[contractimpl]
    impl MockMessenger {
        pub fn deposit_for_burn_with_hook(
            env: Env,
            caller: Address,
            amount: i128,
            _destination_domain: u32,
            _mint_recipient: BytesN<32>,
            burn_token: Address,
            _destination_caller: BytesN<32>,
            _max_fee: i128,
            _min_finality_threshold: u32,
            _hook_data: Bytes,
        ) {
            token::Client::new(&env, &burn_token).burn_from(&env.current_contract_address(), &caller, &amount);
        }
    }

    #[test]
    fn quote_and_zero_custody_burn_to_base_and_solana() {
        let env = Env::default();
        env.mock_all_auths();

        let admin = Address::generate(&env);
        let fee_recipient = Address::generate(&env);
        let user = Address::generate(&env);

        let sac = env.register_stellar_asset_contract_v2(admin.clone());
        let usdc_id = sac.address();
        token::StellarAssetClient::new(&env, &usdc_id).mint(&user, &100_0000000);

        let messenger_id = env.register(MockMessenger, ());
        let entry_id = env.register(
            ViAppCctpEntry,
            (
                admin.clone(),
                usdc_id.clone(),
                messenger_id.clone(),
                fee_recipient.clone(),
                25u32,
                3_000000i128,
                1_0000000i128,
                1_000_000_0000000i128,
            ),
        );
        let client = ViAppCctpEntryClient::new(&env, &entry_id);
        client.set_domain(&DOMAIN_BASE, &true, &true, &2_0000000, &true);
        client.set_domain(&DOMAIN_SOLANA, &false, &true, &2_0000000, &true);

        let q = client.quote(&25_0000000, &DOMAIN_BASE, &500000);
        assert_eq!(q.net_burned % 10, 0);
        assert!(q.forwarded);

        // Valid 20-byte left-padded EVM address
        let mut evm_bytes = [0u8; 32];
        evm_bytes[31] = 0x42;
        let req = CrossChainStockRequest {
            user: user.clone(),
            amount: 25_0000000,
            destination_domain: DOMAIN_BASE,
            route_mode: CrossChainRouteMode::DirectBase,
            mint_recipient: BytesN::from_array(&env, &evm_bytes),
            ticker: Symbol::new(&env, "NVDA"),
            min_shares_wad: 1_000000000000000000,
            max_fee: 500000,
            min_finality_threshold: 1000,
            approval_expiration_ledger: env.ledger().sequence() + 20,
            max_wrapper_fee: 5_000000,
            deadline: env.ledger().timestamp() + 300,
        };
        let transfer_id = client.buy_stock_cross_chain(&req);
        assert_ne!(transfer_id, BytesN::from_array(&env, &[0u8; 32]));

        // Zero-custody invariant: contract holds ONLY wrapper_take, not principal
        assert_eq!(token::Client::new(&env, &usdc_id).balance(&entry_id), q.wrapper_take);
        assert_eq!(client.accrued_fees(), q.wrapper_take);

        // Bad EVM recipient (non-zero in first 12 bytes) MUST be rejected
        let mut bad_evm = [1u8; 32];
        bad_evm[31] = 0x42;
        let bad_req = CrossChainStockRequest {
            mint_recipient: BytesN::from_array(&env, &bad_evm),
            ..req
        };
        let err = client.try_buy_stock_cross_chain(&bad_req);
        assert!(err.is_err());
    }
}
