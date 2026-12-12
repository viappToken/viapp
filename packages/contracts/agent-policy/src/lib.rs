#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, Address, Env, Symbol, Vec,
};

const INSTANCE_TTL_THRESHOLD: u32 = 7 * 86_400 / 5;
const INSTANCE_TTL_EXTEND_TO: u32 = 30 * 86_400 / 5;
const PERSISTENT_TTL_THRESHOLD: u32 = 30 * 86_400 / 5;
const PERSISTENT_TTL_EXTEND_TO: u32 = 95 * 86_400 / 5;
const SECS_PER_DAY: u64 = 86_400;
const MAX_ALLOWED_TICKERS: u32 = 16;

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AgentPolicy {
    pub owner: Address,
    pub agent: Address,
    pub daily_cap_stroops: i128,
    pub max_tx_stroops: i128,
    pub allowed_tickers: Vec<Symbol>,
    pub expires_at: u64,
    pub active: bool,
    pub executions: u32,
}

#[contracttype]
#[derive(Clone)]
pub enum PolicyKey {
    Admin,
    PolicyCount,
    Policy(Address, Address),
    DailySpend(Address, Address, u64),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum PolicyError {
    InvalidCap = 1,
    TooManyTickers = 2,
    EmptyTickers = 3,
    PolicyNotFound = 4,
    PolicyRevoked = 5,
    PolicyExpired = 6,
    TickerNotAllowed = 7,
    TxCapExceeded = 8,
    DailyCapExceeded = 9,
    InvalidAmount = 10,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AgentPolicyUpdated {
    #[topic]
    pub owner: Address,
    #[topic]
    pub agent: Address,
    pub daily_cap_stroops: i128,
    pub max_tx_stroops: i128,
    pub expires_at: u64,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AgentPolicyRevoked {
    #[topic]
    pub owner: Address,
    #[topic]
    pub agent: Address,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DelegatedExecutionApproved {
    #[topic]
    pub owner: Address,
    #[topic]
    pub agent: Address,
    pub ticker: Symbol,
    pub amount_stroops: i128,
    pub destination_domain: u32,
    pub remaining_daily_stroops: i128,
}

/// Delegated Stock-Buying & Holiday Auto-Gifting Agent Policy (Protocol 27+ CAP-0071 pattern).
/// Lets users delegate an AI agent or DCA bot to purchase/gift allowlisted stocks under hard
/// on-chain daily USD caps, per-transaction limits, and instant user revocation.
#[contract]
pub struct ViAppAgentPolicy;

impl ViAppAgentPolicy {
    fn bump_instance(env: &Env) {
        env.storage()
            .instance()
            .extend_ttl(INSTANCE_TTL_THRESHOLD, INSTANCE_TTL_EXTEND_TO);
    }

    fn bump_persistent(env: &Env, key: &PolicyKey) {
        env.storage()
            .persistent()
            .extend_ttl(key, PERSISTENT_TTL_THRESHOLD, PERSISTENT_TTL_EXTEND_TO);
    }

    fn current_day(env: &Env) -> u64 {
        env.ledger().timestamp() / SECS_PER_DAY
    }
}

#[contractimpl]
impl ViAppAgentPolicy {
    pub fn __constructor(env: Env, admin: Address) {
        env.storage().instance().set(&PolicyKey::Admin, &admin);
        env.storage().instance().set(&PolicyKey::PolicyCount, &0u64);
        Self::bump_instance(&env);
    }

    pub fn policy_count(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&PolicyKey::PolicyCount)
            .unwrap_or(0)
    }

    /// Owner sets or updates a delegated agent policy with hard daily/per-tx caps and allowlisted stock tickers.
    pub fn set_policy(
        env: Env,
        owner: Address,
        agent: Address,
        daily_cap_stroops: i128,
        max_tx_stroops: i128,
        allowed_tickers: Vec<Symbol>,
        expires_at: u64,
    ) -> Result<AgentPolicy, PolicyError> {
        owner.require_auth();
        if daily_cap_stroops <= 0 || max_tx_stroops <= 0 || max_tx_stroops > daily_cap_stroops {
            return Err(PolicyError::InvalidCap);
        }
        if allowed_tickers.is_empty() {
            return Err(PolicyError::EmptyTickers);
        }
        if allowed_tickers.len() > MAX_ALLOWED_TICKERS {
            return Err(PolicyError::TooManyTickers);
        }
        if expires_at <= env.ledger().timestamp() {
            return Err(PolicyError::PolicyExpired);
        }

        let key = PolicyKey::Policy(owner.clone(), agent.clone());
        let is_new = !env.storage().persistent().has(&key);
        let policy = AgentPolicy {
            owner: owner.clone(),
            agent: agent.clone(),
            daily_cap_stroops,
            max_tx_stroops,
            allowed_tickers,
            expires_at,
            active: true,
            executions: 0,
        };
        env.storage().persistent().set(&key, &policy);
        Self::bump_persistent(&env, &key);

        if is_new {
            let next = Self::policy_count(env.clone()) + 1;
            env.storage().instance().set(&PolicyKey::PolicyCount, &next);
        }
        Self::bump_instance(&env);

        AgentPolicyUpdated {
            owner,
            agent,
            daily_cap_stroops,
            max_tx_stroops,
            expires_at,
        }
        .publish(&env);

        Ok(policy)
    }

    /// Owner immediately revokes an agent's delegated stock-buying authority.
    pub fn revoke_policy(env: Env, owner: Address, agent: Address) -> Result<(), PolicyError> {
        owner.require_auth();
        let key = PolicyKey::Policy(owner.clone(), agent.clone());
        let mut policy: AgentPolicy = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(PolicyError::PolicyNotFound)?;
        policy.active = false;
        env.storage().persistent().set(&key, &policy);
        Self::bump_persistent(&env, &key);
        Self::bump_instance(&env);

        AgentPolicyRevoked { owner, agent }.publish(&env);
        Ok(())
    }

    pub fn get_policy(env: Env, owner: Address, agent: Address) -> Option<AgentPolicy> {
        env.storage()
            .persistent()
            .get(&PolicyKey::Policy(owner, agent))
    }

    pub fn remaining_daily_budget(env: Env, owner: Address, agent: Address) -> i128 {
        let Some(policy) = Self::get_policy(env.clone(), owner.clone(), agent.clone()) else {
            return 0;
        };
        if !policy.active || env.ledger().timestamp() > policy.expires_at {
            return 0;
        }
        let spent: i128 = env
            .storage()
            .persistent()
            .get(&PolicyKey::DailySpend(owner, agent, Self::current_day(&env)))
            .unwrap_or(0);
        (policy.daily_cap_stroops - spent).max(0)
    }

    /// Called by the delegated AI agent / DCA bot before executing a stock buy or gift via CCTP/GiftVault.
    /// Enforces allowlisted ticker, per-tx limit, daily rolling spend cap, expiry, and active status.
    pub fn authorize_execution(
        env: Env,
        owner: Address,
        agent: Address,
        ticker: Symbol,
        amount_stroops: i128,
        destination_domain: u32,
    ) -> Result<i128, PolicyError> {
        agent.require_auth();
        if amount_stroops <= 0 {
            return Err(PolicyError::InvalidAmount);
        }
        let key = PolicyKey::Policy(owner.clone(), agent.clone());
        let mut policy: AgentPolicy = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(PolicyError::PolicyNotFound)?;
        if !policy.active {
            return Err(PolicyError::PolicyRevoked);
        }
        if env.ledger().timestamp() > policy.expires_at {
            return Err(PolicyError::PolicyExpired);
        }
        if amount_stroops > policy.max_tx_stroops {
            return Err(PolicyError::TxCapExceeded);
        }

        let mut ticker_ok = false;
        for allowed in policy.allowed_tickers.iter() {
            if allowed == ticker {
                ticker_ok = true;
                break;
            }
        }
        if !ticker_ok {
            return Err(PolicyError::TickerNotAllowed);
        }

        let spend_key = PolicyKey::DailySpend(owner.clone(), agent.clone(), Self::current_day(&env));
        let spent_today: i128 = env.storage().persistent().get(&spend_key).unwrap_or(0);
        let new_spent = spent_today + amount_stroops;
        if new_spent > policy.daily_cap_stroops {
            return Err(PolicyError::DailyCapExceeded);
        }

        env.storage().persistent().set(&spend_key, &new_spent);
        Self::bump_persistent(&env, &spend_key);

        policy.executions += 1;
        env.storage().persistent().set(&key, &policy);
        Self::bump_persistent(&env, &key);
        Self::bump_instance(&env);

        let remaining = policy.daily_cap_stroops - new_spent;
        DelegatedExecutionApproved {
            owner,
            agent,
            ticker,
            amount_stroops,
            destination_domain,
            remaining_daily_stroops: remaining,
        }
        .publish(&env);

        Ok(remaining)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use soroban_sdk::{
        symbol_short,
        testutils::{Address as _, Ledger},
        vec, Env,
    };

    #[test]
    fn delegated_agent_enforces_daily_cap_ticker_allowlist_and_revocation() {
        let env = Env::default();
        env.mock_all_auths();
        env.ledger().set_timestamp(100_000);

        let admin = Address::generate(&env);
        let owner = Address::generate(&env);
        let agent = Address::generate(&env);

        let contract_id = env.register(ViAppAgentPolicy, (&admin,));
        let client = ViAppAgentPolicyClient::new(&env, &contract_id);

        let tickers = vec![&env, symbol_short!("NVDA"), symbol_short!("AAPL")];
        // $50/day cap, $30/tx max
        client.set_policy(
            &owner,
            &agent,
            &500_000_000i128,
            &300_000_000i128,
            &tickers,
            &200_000u64,
        );
        assert!(!env.auths().is_empty());

        // Authorized $25 NVDA buy succeeds -> $25 remaining today
        let rem1 = client.authorize_execution(&owner, &agent, &symbol_short!("NVDA"), &250_000_000, &6);
        assert_eq!(rem1, 250_000_000);

        // Unlisted ticker TSLA rejected
        assert!(client
            .try_authorize_execution(&owner, &agent, &symbol_short!("TSLA"), &100_000_000, &6)
            .is_err());

        // Exceeding remaining daily cap ($30 > $25 left) rejected
        assert!(client
            .try_authorize_execution(&owner, &agent, &symbol_short!("AAPL"), &300_000_000, &6)
            .is_err());

        // Another $25 AAPL hits exact daily cap -> $0 left
        let rem2 = client.authorize_execution(&owner, &agent, &symbol_short!("AAPL"), &250_000_000, &5);
        assert_eq!(rem2, 0);

        // Next day resets budget, then owner revokes policy -> rejected
        env.ledger().set_timestamp(100_000 + 86_400);
        assert_eq!(client.remaining_daily_budget(&owner, &agent), 500_000_000);
        client.revoke_policy(&owner, &agent);
        assert!(client
            .try_authorize_execution(&owner, &agent, &symbol_short!("NVDA"), &50_000_000, &6)
            .is_err());
    }
}
