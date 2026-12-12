#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, panic_with_error, Address,
    Env, Symbol,
};

const INSTANCE_TTL_THRESHOLD: u32 = 7 * 86_400 / 5;
const INSTANCE_TTL_EXTEND_TO: u32 = 30 * 86_400 / 5;
const PERSISTENT_TTL_THRESHOLD: u32 = 30 * 86_400 / 5;
const PERSISTENT_TTL_EXTEND_TO: u32 = 95 * 86_400 / 5;
const BPS_DENOM: i128 = 10_000;

/// Independent oracle sources aggregated by ViAppPriceOracle:
/// 0 = Reflector (SEP-40), 1 = Pyth Hermes, 2 = RedStone / Independent Market Feed.
pub const SOURCE_REFLECTOR: u32 = 0;
pub const SOURCE_PYTH: u32 = 1;
pub const SOURCE_REDSTONE: u32 = 2;

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PriceSample {
    pub price_e8: i128,
    pub updated_at: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct OracleConfig {
    pub max_age_secs: u64,
    pub max_spread_bps: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MedianQuote {
    pub ticker: Symbol,
    pub median_e8: i128,
    pub min_e8: i128,
    pub max_e8: i128,
    pub spread_bps: u32,
    pub oldest_at: u64,
    pub newest_at: u64,
}

#[contracttype]
#[derive(Clone)]
pub enum OracleKey {
    Admin,
    Config,
    Feeder(u32),
    Feed(Symbol, u32),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum OracleError {
    AlreadyInitialized = 1,
    NotAuthorized = 2,
    InvalidSource = 3,
    InvalidPrice = 4,
    InvalidConfig = 5,
    MissingFeed = 6,
    StalePrice = 7,
    SpreadExceeded = 8,
    QuoteDivergence = 9,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct OraclePriceUpdated {
    #[topic]
    pub ticker: Symbol,
    #[topic]
    pub source_id: u32,
    pub price_e8: i128,
    pub updated_at: u64,
}

#[contract]
pub struct ViAppPriceOracle;

impl ViAppPriceOracle {
    fn bump_instance(env: &Env) {
        env.storage()
            .instance()
            .extend_ttl(INSTANCE_TTL_THRESHOLD, INSTANCE_TTL_EXTEND_TO);
    }

    fn bump_persistent(env: &Env, key: &OracleKey) {
        env.storage()
            .persistent()
            .extend_ttl(key, PERSISTENT_TTL_THRESHOLD, PERSISTENT_TTL_EXTEND_TO);
    }

    fn require_admin(env: &Env) -> Address {
        let admin: Address = env
            .storage()
            .instance()
            .get(&OracleKey::Admin)
            .expect("admin missing");
        admin.require_auth();
        Self::bump_instance(env);
        admin
    }

    fn sort3(a: i128, b: i128, c: i128) -> (i128, i128, i128) {
        let mut arr = [a, b, c];
        if arr[0] > arr[1] {
            arr.swap(0, 1);
        }
        if arr[1] > arr[2] {
            arr.swap(1, 2);
        }
        if arr[0] > arr[1] {
            arr.swap(0, 1);
        }
        (arr[0], arr[1], arr[2])
    }
}

#[contractimpl]
impl ViAppPriceOracle {
    /// Atomic CAP-0058 constructor configuring max staleness and max cross-oracle divergence (default 250 bps = 2.5%).
    pub fn __constructor(env: Env, admin: Address, max_age_secs: u64, max_spread_bps: u32) {
        if max_age_secs == 0 || max_spread_bps == 0 || max_spread_bps > 5_000 {
            panic_with_error!(&env, OracleError::InvalidConfig);
        }
        env.storage().instance().set(&OracleKey::Admin, &admin);
        env.storage().instance().set(
            &OracleKey::Config,
            &OracleConfig {
                max_age_secs,
                max_spread_bps,
            },
        );
        Self::bump_instance(&env);
    }

    pub fn config(env: Env) -> OracleConfig {
        env.storage()
            .instance()
            .get(&OracleKey::Config)
            .expect("config missing")
    }

    pub fn set_config(
        env: Env,
        max_age_secs: u64,
        max_spread_bps: u32,
    ) -> Result<(), OracleError> {
        Self::require_admin(&env);
        if max_age_secs == 0 || max_spread_bps == 0 || max_spread_bps > 5_000 {
            return Err(OracleError::InvalidConfig);
        }
        env.storage().instance().set(
            &OracleKey::Config,
            &OracleConfig {
                max_age_secs,
                max_spread_bps,
            },
        );
        Ok(())
    }

    pub fn set_feeder(env: Env, source_id: u32, feeder: Address) -> Result<(), OracleError> {
        Self::require_admin(&env);
        if source_id > SOURCE_REDSTONE {
            return Err(OracleError::InvalidSource);
        }
        let key = OracleKey::Feeder(source_id);
        env.storage().persistent().set(&key, &feeder);
        Self::bump_persistent(&env, &key);
        Ok(())
    }

    /// Push a fresh price sample (USD × 10^8) for one of the 3 sources (0=Reflector, 1=Pyth, 2=RedStone).
    pub fn push_price(
        env: Env,
        caller: Address,
        ticker: Symbol,
        source_id: u32,
        price_e8: i128,
        observed_at: u64,
    ) -> Result<(), OracleError> {
        caller.require_auth();
        if source_id > SOURCE_REDSTONE {
            return Err(OracleError::InvalidSource);
        }
        if price_e8 <= 0 {
            return Err(OracleError::InvalidPrice);
        }
        let admin: Address = env
            .storage()
            .instance()
            .get(&OracleKey::Admin)
            .expect("admin missing");
        let allowed_feeder: Option<Address> = env
            .storage()
            .persistent()
            .get(&OracleKey::Feeder(source_id));
        if caller != admin && Some(caller) != allowed_feeder {
            return Err(OracleError::NotAuthorized);
        }

        let now = env.ledger().timestamp();
        let ts = if observed_at == 0 || observed_at > now {
            now
        } else {
            observed_at
        };
        let key = OracleKey::Feed(ticker.clone(), source_id);
        env.storage().persistent().set(
            &key,
            &PriceSample {
                price_e8,
                updated_at: ts,
            },
        );
        Self::bump_persistent(&env, &key);
        Self::bump_instance(&env);

        OraclePriceUpdated {
            ticker,
            source_id,
            price_e8,
            updated_at: ts,
        }
        .publish(&env);
        Ok(())
    }

    /// Push all 3 independent oracle observations atomically in one transaction (admin or authorized feeder).
    pub fn push_trio(
        env: Env,
        caller: Address,
        ticker: Symbol,
        reflector_e8: i128,
        pyth_e8: i128,
        redstone_e8: i128,
    ) -> Result<MedianQuote, OracleError> {
        caller.require_auth();
        let admin: Address = env
            .storage()
            .instance()
            .get(&OracleKey::Admin)
            .expect("admin missing");
        if caller != admin {
            return Err(OracleError::NotAuthorized);
        }
        if reflector_e8 <= 0 || pyth_e8 <= 0 || redstone_e8 <= 0 {
            return Err(OracleError::InvalidPrice);
        }
        let now = env.ledger().timestamp();
        let prices = [
            (SOURCE_REFLECTOR, reflector_e8),
            (SOURCE_PYTH, pyth_e8),
            (SOURCE_REDSTONE, redstone_e8),
        ];
        for (src, px) in prices {
            let key = OracleKey::Feed(ticker.clone(), src);
            env.storage().persistent().set(
                &key,
                &PriceSample {
                    price_e8: px,
                    updated_at: now,
                },
            );
            Self::bump_persistent(&env, &key);
            OraclePriceUpdated {
                ticker: ticker.clone(),
                source_id: src,
                price_e8: px,
                updated_at: now,
            }
            .publish(&env);
        }
        Self::bump_instance(&env);
        Self::median_price(env, ticker)
    }

    pub fn get_feed(env: Env, ticker: Symbol, source_id: u32) -> Option<PriceSample> {
        env.storage()
            .persistent()
            .get(&OracleKey::Feed(ticker, source_id))
    }

    /// Compute the 3-source median and enforce both freshness (<= max_age_secs) and spread (<= max_spread_bps, default 2.5%).
    pub fn median_price(env: Env, ticker: Symbol) -> Result<MedianQuote, OracleError> {
        let cfg: OracleConfig = env
            .storage()
            .instance()
            .get(&OracleKey::Config)
            .expect("config missing");
        let s0: PriceSample = env
            .storage()
            .persistent()
            .get(&OracleKey::Feed(ticker.clone(), SOURCE_REFLECTOR))
            .ok_or(OracleError::MissingFeed)?;
        let s1: PriceSample = env
            .storage()
            .persistent()
            .get(&OracleKey::Feed(ticker.clone(), SOURCE_PYTH))
            .ok_or(OracleError::MissingFeed)?;
        let s2: PriceSample = env
            .storage()
            .persistent()
            .get(&OracleKey::Feed(ticker.clone(), SOURCE_REDSTONE))
            .ok_or(OracleError::MissingFeed)?;

        let now = env.ledger().timestamp();
        let oldest_at = s0.updated_at.min(s1.updated_at).min(s2.updated_at);
        let newest_at = s0.updated_at.max(s1.updated_at).max(s2.updated_at);
        if now.saturating_sub(oldest_at) > cfg.max_age_secs {
            return Err(OracleError::StalePrice);
        }

        let (min_e8, median_e8, max_e8) = Self::sort3(s0.price_e8, s1.price_e8, s2.price_e8);
        if median_e8 <= 0 {
            return Err(OracleError::InvalidPrice);
        }
        let spread_bps = (((max_e8 - min_e8) * BPS_DENOM) / median_e8) as u32;
        if spread_bps > cfg.max_spread_bps {
            return Err(OracleError::SpreadExceeded);
        }

        Ok(MedianQuote {
            ticker,
            median_e8,
            min_e8,
            max_e8,
            spread_bps,
            oldest_at,
            newest_at,
        })
    }

    /// Guard called before allowing a stock gift/buy: verifies live 3-source median AND that `quoted_price_e8` is within max_spread_bps.
    pub fn assert_quote_within_guard(
        env: Env,
        ticker: Symbol,
        quoted_price_e8: i128,
    ) -> Result<MedianQuote, OracleError> {
        if quoted_price_e8 <= 0 {
            return Err(OracleError::InvalidPrice);
        }
        let cfg: OracleConfig = env
            .storage()
            .instance()
            .get(&OracleKey::Config)
            .expect("config missing");
        let quote = Self::median_price(env, ticker)?;
        let diff = (quoted_price_e8 - quote.median_e8).abs();
        let dev_bps = ((diff * BPS_DENOM) / quote.median_e8) as u32;
        if dev_bps > cfg.max_spread_bps {
            return Err(OracleError::QuoteDivergence);
        }
        Ok(quote)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use soroban_sdk::{
        symbol_short,
        testutils::{Address as _, Ledger},
        Env,
    };

    #[test]
    fn median_guard_accepts_tight_trio_and_rejects_divergence_and_staleness() {
        let env = Env::default();
        env.mock_all_auths();
        env.ledger().set_timestamp(10_000);

        let admin = Address::generate(&env);
        let contract_id = env.register(ViAppPriceOracle, (&admin, 900u64, 250u32));
        let client = ViAppPriceOracleClient::new(&env, &contract_id);

        let nvda = symbol_short!("NVDA");
        // Tight trio: Reflector $130.00, Pyth $130.50, RedStone $131.00 -> spread ~76 bps <= 250 bps
        let q = client.push_trio(
            &admin,
            &nvda,
            &13_000_000_000i128,
            &13_050_000_000i128,
            &13_100_000_000i128,
        );
        assert_eq!(q.median_e8, 13_050_000_000);
        assert!(q.spread_bps < 100);
        assert!(!env.auths().is_empty());

        // Quote within 2.5% passes
        let verified = client.assert_quote_within_guard(&nvda, &13_150_000_000i128);
        assert_eq!(verified.median_e8, 13_050_000_000);

        // Quote diverging > 2.5% fails
        let bad_quote = client.try_assert_quote_within_guard(&nvda, &14_000_000_000i128);
        assert!(bad_quote.is_err());

        // Diverging feeds (>2.5% spread: $130 vs $138) fail
        let tsla = symbol_short!("TSLA");
        let div = client.try_push_trio(
            &admin,
            &tsla,
            &13_000_000_000i128,
            &13_100_000_000i128,
            &13_800_000_000i128,
        );
        assert!(div.is_err());

        // Stale price (>900s) fails
        env.ledger().set_timestamp(11_000);
        let stale = client.try_median_price(&nvda);
        assert!(stale.is_err());
    }
}
