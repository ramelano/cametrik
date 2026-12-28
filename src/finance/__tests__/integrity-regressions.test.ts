import { describe, expect, it } from "vitest";
import { accountBalances, accountHasHistory, activeAccounts, partyHasHistory, installmentRemaining, reconcileInstallmentPayments, cashFlow, dueItems, partyBalances, buildOutgoingChequeSettlement, effectiveFinanceEntries, chequeEntryFieldsChanged, isLocked, periodTotals, splitInstallments, EMPTY_EXTRAS, type FinanceAccount, type FinanceEntry, type FinanceInstallment, type FinanceTransfer, type FinanceParty, type FinanceBill, type FinanceCheque } from "../model";
import { parseMoneyEntry, parseAmount } from "../ui";

const cash:FinanceAccount={id:"cash",name:"Cash",type:"cash",openingBalance:1000,sortOrder:0};
const bank:FinanceAccount={id:"bank",name:"Bank",type:"bank",openingBalance:0,sortOrder:1};
const transfer:FinanceTransfer={id:"t",fromAccountId:"cash",toAccountId:"bank",date:"2026-12-01",amount:200};
const party:FinanceParty={id:"vendor",name:"Vendor",kind:"supplier",openingBalance:0};
const bill:FinanceBill={id:"b",partyId:"vendor",amount:1400,date:"2026-12-19",dueDate:"2027-01-10"};
describe("historical master integrity",()=>{
 it("does not lose or create money when imported transfer endpoints are missing",()=>{
  expect(accountBalances([cash,bank],[],[transfer],"cash").total).toBe(1000);
  expect(accountBalances([cash],[],[transfer],"cash").total).toBe(1000);
  expect(accountBalances([cash],[],[{...transfer,fromAccountId:"bank",toAccountId:"cash"}],"cash").total).toBe(1000);
  expect(accountBalances([cash],[],[transfer],"missing-fallback").total).toBe(1000);
 });
 it("blocks deleting used account and preserves historical deleted account instead of hiding funds",()=>{
  const extras={...EMPTY_EXTRAS,accounts:[cash,{...bank,isDeleted:true}],transfers:[transfer]};
  expect(accountHasHistory(bank,extras,[])).toBe(true);
  const historical=activeAccounts(extras,[]);
  expect(historical.find(a=>a.id==="bank")).toMatchObject({isArchived:true,isDeleted:true});
  const totals=accountBalances(historical,[],[transfer],"cash");
  expect(totals.total).toBe(1000);expect(totals.rows.find(r=>r.account.id==="bank")?.balance).toBe(200);
  expect(accountHasHistory(bank,EMPTY_EXTRAS,[])).toBe(false);
 });
 it("retains creditor obligations after legacy deletion/import and prevents new deletion",()=>{
  expect(partyHasHistory(party,{...EMPTY_EXTRAS,bills:[bill]},[])).toBe(true);
  expect(partyBalances([{...party,isDeleted:true}],[bill],[])[0]).toMatchObject({balance:1400,party:{isArchived:true}});
  expect(partyBalances([],[bill],[])[0].balance).toBe(1400);
  expect(partyHasHistory(party,EMPTY_EXTRAS,[])).toBe(false);
 });
});
describe("legacy installment allocations",()=>{
 it("retains fallback-only payment reference through partial and full allocation and reversals",()=>{
  const plan:FinanceInstallment={id:"i",customerName:"Test",direction:"in",amount:1000,dueDate:"2027-01-05",status:"paid",paidEntryId:"legacy"};
  const e:FinanceEntry={id:"legacy",kind:"income",amount:300,date:"2026-12-20"};
  const p:FinanceEntry={id:"next",kind:"income",amount:200,date:"2026-12-27",installmentId:plan.id};
  expect(installmentRemaining(plan,[e,p])).toBe(500);
  const revised=reconcileInstallmentPayments([plan],[e,p],[plan.id],"now")[0];
  expect(revised).toMatchObject({status:"open",paidEntryId:"legacy"});
  expect(installmentRemaining(revised,[e,p])).toBe(500);
  const full={...p,amount:700};
  const paid=reconcileInstallmentPayments([revised],[e,full],[plan.id],"now2")[0];
  expect(installmentRemaining(paid,[e,full])).toBe(0);
  expect(paid.paidEntryId).toBe("legacy");
  expect(installmentRemaining(reconcileInstallmentPayments([paid],[e],[plan.id],"later")[0],[e])).toBe(700);
 });
});
describe("strict signed and positive financial entry",()=>{
 it("rejects malformed, ambiguous and nonnumeric formats, allows valid signed openings",()=>{
  for (const raw of ["1,250.50","12,3,4","1e5","NaN","1.2.3","0x12"]) {expect(parseMoneyEntry(raw)).toBeNaN();expect(parseAmount(raw)).toBeNaN();}
  expect(parseAmount("-1.250,50")).toBe(-1250.50);
  expect(parseAmount("− ₺ 1.250,50")).toBe(-1250.50);
  expect(parseMoneyEntry("-1.250,50")).toBeNaN();
 });
});
describe("cash forecast and cheque settlement",()=>{
 const incoming:FinanceCheque={id:"c",kind:"cek",direction:"in",amount:800,issueDate:"2026-12-27",dueDate:"2027-01-15",entryId:"p",status:"portfolio"};
 const receipt:FinanceEntry={id:"p",kind:"income",amount:800,date:"2026-12-27",chequeId:incoming.id,accountId:"portfolio"};
 it("includes bills and portfolio cheques in forecast, not cheque issue as cash",()=>{
  const more={bills:[bill],parties:[party],cheques:[incoming]};
  const due=dueItems([],[receipt],"2026-12-27",[],more);
  expect(due.map(d=>d.amount).sort((a,b)=>a-b)).toEqual([800,1400]);
  const flow=cashFlow([receipt],[],"2026-12-27",6,3,more);
  expect(flow.find(f=>f.month==="2026-12")?.inflow).toBe(0);
  expect(flow.find(f=>f.month==="2027-01")).toMatchObject({expectedIn:800,expectedOut:1400});
 });
 it("shows overdue forecast now and includes actual collected cheque exactly once",()=>{
  const paid={...incoming,status:"collected" as const,settleEntryId:"collected"};
  const transfers=[{id:"collected",fromAccountId:"portfolio",toAccountId:"bank",date:"2027-01-10",amount:800}];
  const flow=cashFlow([receipt],[],"2027-02-01",6,3,{bills:[bill],parties:[party],cheques:[paid],transfers});
  expect(flow.find(f=>f.month==="2026-12")?.inflow).toBe(0);
  expect(flow.find(f=>f.month==="2027-01")).toMatchObject({inflow:800,expectedIn:0});
  expect(flow.find(f=>f.month==="2027-02")?.expectedOut).toBe(1400);
 });
 it("settles outgoing cheque on open day without rewriting locked issue, and never doubles balance/installment",()=>{
  const c:FinanceCheque={id:"out",kind:"cek",direction:"out",amount:600,issueDate:"2026-12-20",dueDate:"2027-01-20",entryId:"original",status:"portfolio"};
  const original:FinanceEntry={id:"original",chequeId:c.id,kind:"expense",amount:600,date:"2026-12-20",dueDate:"2027-01-20",isClosed:false,accountId:"bank",partyId:"vendor",installmentId:"i"};
  expect(isLocked(original.date,"2026-12-31")).toBe(true);
  const result=buildOutgoingChequeSettlement(c,original,"2027-01-21","bank","now")!;
  expect(isLocked(result.entry.date,"2026-12-31")).toBe(false);
  expect(original).toMatchObject({id:"original",isClosed:false,date:"2026-12-20"});
  const effective=effectiveFinanceEntries([original,result.entry],[result.cheque]);
  expect(effective).toEqual([result.entry]);
  expect(effectiveFinanceEntries([original,result.entry],[c])).toEqual([result.entry]); // ledger can arrive before metadata
  expect(periodTotals(effective,"2026-12-01","2026-12-31").outflow).toBe(0);
  expect(periodTotals(effective,"2027-01-01","2027-01-31").outflow).toBe(600);
  expect(partyBalances([party],[bill],effective)[0].balance).toBe(800);
  const plan:FinanceInstallment={id:"i",customerName:"Test",direction:"out",amount:1000,dueDate:"2027-01-20",status:"open"};
  expect(installmentRemaining(plan,effective)).toBe(400);
  expect(dueItems([plan],[original,result.entry],"2027-01-21",[],{cheques:[result.cheque]})[0].amount).toBe(400);
  expect(buildOutgoingChequeSettlement(result.cheque,original,"2027-01-22","bank","now")).toBeNull();
 });
 it("cannot move incoming cheque to different account, customer or date by ordinary editing",()=>{
  expect(chequeEntryFieldsChanged(receipt,{...receipt,accountId:"bank"})).toBe(true);
  expect(chequeEntryFieldsChanged(receipt,{...receipt,date:"2026-12-31"})).toBe(true);
  expect(chequeEntryFieldsChanged(receipt,{...receipt,customerName:"wrong"})).toBe(true);
  expect(chequeEntryFieldsChanged(receipt,{...receipt,description:"Note"})).toBe(false);
 });
});


describe("vendor opening advance and integer-kuruş installment regression",()=>{
  it("applies the negative opening supplier balance consistently to remaining bills and forecast",()=>{
    const advance = {...party,openingBalance:-200};
    const future={...bill,amount:1000,dueDate:"2027-01-10"};
    const more={bills:[future],parties:[advance]};
    expect(partyBalances([advance],[future],[])[0]).toMatchObject({balance:800,openBills:1});
    expect(dueItems([],[],"2026-12-27",[],more)).toMatchObject([{amount:800,direction:"out"}]);
    expect(cashFlow([],[],"2026-12-27",6,3,more).find(f=>f.month==="2027-01")?.expectedOut).toBe(800);
    const newPayment:FinanceEntry={id:"p",kind:"expense",amount:800,date:"2026-12-27",partyId:advance.id};
    expect(partyBalances([advance],[future],[newPayment])[0]).toMatchObject({balance:0,openBills:0});
    expect(dueItems([],[newPayment],"2026-12-27",[],more)).toEqual([]);
    const oldDebt={...party,openingBalance:200};
    const payment:FinanceEntry={...newPayment,amount:300};
    expect(partyBalances([oldDebt],[future],[payment])[0].balance).toBe(900);
    expect(dueItems([],[payment],"2026-12-27",[],{bills:[future],parties:[oldDebt]})[0].amount).toBe(900);
    const excess={...party,openingBalance:-1200};
    expect(partyBalances([excess],[future],[])[0]).toMatchObject({balance:-200,openBills:0});
    expect(dueItems([],[],"2026-12-27",[],{bills:[future],parties:[excess]})).toEqual([]);
  });
  it("never introduces a kuruş imbalance from binary floating point before splitting",()=>{
    expect(splitInstallments(1.16,2,"2027-01-31").map(p=>p.amount)).toEqual([0.58,0.58]);
    expect(splitInstallments(1000,3,"2027-01-31").map(p=>p.amount)).toEqual([333.33,333.33,333.34]);
    for(let cents=1;cents<1871;cents+=13)for(let n=1;n<=30;n++){
      const amounts=splitInstallments(cents/100,n,"2027-01-01").map(p=>Math.round(p.amount*100));
      expect(amounts.reduce((a,b)=>a+b,0)).toBe(cents);
      expect(amounts[0]).toBe(Math.floor(cents/n));
      expect(amounts.slice(0,-1).every(v=>v===amounts[0])).toBe(true);
    }
  });
});
