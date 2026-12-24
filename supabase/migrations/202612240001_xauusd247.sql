begin;
alter table public.alerts drop constraint alerts_symbol_check,
  add constraint alerts_symbol_check check (
    symbol in ('XAUUSD','XAGUSD','XAUUSD247','BTCUSD','ETHUSD','EURUSD',
      'GBPUSD','USDJPY','USDCHF','USDCAD','AUDUSD','NZDUSD')
  );
commit;
