import type { Pool } from 'pg';

type AccountCheck = { name: string; balancePaise: number; linesPaise: number };

/**
 * Proves that no money was lost or invented:
 * 1. every balance equals the sum of that account's ledger lines
 * 2. all balances together are zero, because the Bank goes down by whatever everyone else holds
 */
export async function checkLedger(pool: Pool) {
  const result = await pool.query<AccountCheck>(`
    SELECT a.name,
           a.balance_paise AS "balancePaise",
           coalesce(sum(e.amount_paise), 0)::bigint AS "linesPaise"
    FROM accounts a
    LEFT JOIN ledger_entries e ON e.account_id = a.id
    GROUP BY a.id
    ORDER BY a.id
  `);

  const totalPaise = result.rows.reduce((total, account) => total + account.balancePaise, 0);
  const mismatches = result.rows.filter((account) => account.balancePaise !== account.linesPaise);

  return { correct: totalPaise === 0 && mismatches.length === 0, totalPaise, mismatches };
}
