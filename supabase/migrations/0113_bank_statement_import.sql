-- Track 2.3: bank statement import.
--
-- Payments recorded from a bank statement carry the statement line's key in
-- metadata.bankTxnKey. One line can pay several invoices (one ledger row
-- each), but never the same invoice twice — so re-importing an overlapping
-- statement, or a double click on "Record", can't double-count money.

create unique index if not exists invoice_payments_bank_txn_uidx
  on public.invoice_payments (invoice_id, (metadata ->> 'bankTxnKey'))
  where source = 'import' and metadata ? 'bankTxnKey';

-- Lookup by key when previewing an import ("already recorded").
create index if not exists invoice_payments_bank_txn_key_idx
  on public.invoice_payments ((metadata ->> 'bankTxnKey'))
  where source = 'import';
