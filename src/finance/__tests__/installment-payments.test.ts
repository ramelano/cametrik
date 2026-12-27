import { describe, expect, it } from "vitest";
import { cashFlow, dueItems, installmentRemaining, reconcileInstallmentPayments, type FinanceEntry, type FinanceInstallment } from "../model";
import { parseMoneyEntry } from "../ui";

const plan: FinanceInstallment = {id:"i1", customerName:"Test", amount:1000, direction:"in", dueDate:"2027-01-05", status:"open"};
const payment = (id:string, amount:number, kind="income", extra: Partial<FinanceEntry>={}):FinanceEntry => ({id,amount,kind,date:"2026-12-27",installmentId:plan.id,...extra});
describe("installment ledger allocation", ()=>{
  it("shows and projects only the unpaid amount, then closes after the second payment", ()=>{
    const p=[payment("p1",300)];
    expect(installmentRemaining(plan,p)).toBe(700);
    expect(dueItems([plan],p,"2026-12-27")[0].amount).toBe(700);
    expect(cashFlow(p,[plan],"2026-12-27").find(f=>f.month==="2027-01")?.expectedIn).toBe(700);
    const paid=[...p,payment("p2",700)];
    const closed=reconcileInstallmentPayments([plan],paid,[plan.id],"now")[0];
    expect(closed.status).toBe("paid");
    expect(dueItems([closed],paid,"2026-12-27")).toHaveLength(0);
    expect(installmentRemaining(closed,paid,"p2")).toBe(700);
  });
  it("reopens when either linked payment is deleted or reduced, including legacy incorrect paid status", ()=>{
    const closed:FinanceInstallment={...plan,status:"paid",paidEntryId:"p2"};
    const remaining=[payment("p2",700)];
    expect(reconcileInstallmentPayments([closed],remaining,[plan.id],"now")[0]).toMatchObject({status:"open",paidEntryId:""});
    expect(installmentRemaining(closed,remaining)).toBe(300);
    expect(installmentRemaining(closed,[payment("p1",300),payment("p2",200)])).toBe(500);
  });
  it("includes an unclosed outgoing cheque allocation without counting the same due twice", ()=>{
    const out={...plan,direction:"out" as const};
    const entries=[payment("p1",350,"expense",{dueDate:"2027-01-10",isClosed:false})];
    expect(installmentRemaining(out,entries)).toBe(650);
    expect(dueItems([out],entries,"2026-12-27").reduce((sum,d)=>sum+d.amount,0)).toBe(1000);
  });
  it("reopens incoming payment when its cheque is returned, but preserves a deliberate cancellation", ()=>{
    const closed={...plan,status:"paid" as const,paidEntryId:"p1"};
    const entries=[payment("p1",1000),payment("r1",1000,"refund")];
    expect(installmentRemaining(closed,entries)).toBe(1000);
    expect(reconcileInstallmentPayments([closed],entries,[plan.id],"now")[0].status).toBe("open");
    expect(installmentRemaining({...closed,status:"cancelled"},entries)).toBe(0);
  });
  it("preserves imported unlinked paid plans but detects old underpayment linked only by paidEntryId",()=>{
    expect(installmentRemaining({...plan,status:"paid"},[])).toBe(0);
    expect(installmentRemaining({...plan,status:"paid",paidEntryId:"p1"}, [payment("p1",225,"income",{installmentId:""})])).toBe(775);
  });
});
describe("strict money entry used by virman",()=>{
  it("rejects ambiguous grouping instead of silently producing wrong balances",()=>{
    expect(parseMoneyEntry("1,250.50")).toBeNaN();
    expect(parseMoneyEntry("1.250,50")).toBe(1250.50);
    expect(parseMoneyEntry("1e5")).toBeNaN();
    expect(parseMoneyEntry("12,3,4")).toBeNaN();
  });
});
