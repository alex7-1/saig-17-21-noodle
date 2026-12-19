import {fail,nowDay,digest} from './base.js'
import {terms} from './member-insights.js'

export const tag=id=>digest('card:'+id).slice(0,20)
export function memberLedger(db){
 db.exec([
  "CREATE TABLE IF NOT EXISTS m_card (id TEXT PRIMARY KEY, joined INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS m_trade (oid INTEGER PRIMARY KEY REFERENCES orders(id),card TEXT NOT NULL REFERENCES m_card(id),offer TEXT NOT NULL,year INTEGER NOT NULL,value INTEGER NOT NULL,spent INTEGER NOT NULL,earned INTEGER NOT NULL DEFAULT 0,phase TEXT NOT NULL CHECK(phase IN ('hold','paid','void')))",
  "CREATE UNIQUE INDEX IF NOT EXISTS m_annual ON m_trade(card,year) WHERE offer='birthday' AND phase<>'void'",
  "CREATE INDEX IF NOT EXISTS m_person ON m_trade(card,phase,oid)",
  // Private membership access and consent are deliberately outside the financial archive.
  "CREATE TABLE IF NOT EXISTS x_member (id TEXT PRIMARY KEY, joined INTEGER NOT NULL,cookie TEXT UNIQUE NOT NULL,month INTEGER NOT NULL DEFAULT 0,consent INTEGER NOT NULL DEFAULT 0,stamp INTEGER NOT NULL DEFAULT 0,transfer TEXT UNIQUE,expires INTEGER)",
  "CREATE TABLE IF NOT EXISTS x_permission (log INTEGER PRIMARY KEY,card TEXT,at INTEGER,allowed INTEGER,reason TEXT)",
  "CREATE TABLE IF NOT EXISTS x_inbox (id INTEGER PRIMARY KEY AUTOINCREMENT,card TEXT NOT NULL,at INTEGER NOT NULL,rule TEXT NOT NULL,content TEXT NOT NULL,seen INTEGER,hidden INTEGER NOT NULL DEFAULT 0)",
  "CREATE INDEX IF NOT EXISTS x_messages ON x_inbox(card,at)"
 ].join(';\n'))
 const trade=db.prepare('SELECT * FROM m_trade WHERE oid=?')
 const totals=db.prepare("SELECT coalesce(sum(earned-spent),0) balance,coalesce(sum(CASE WHEN phase='hold' THEN spent ELSE 0 END),0) held FROM m_trade WHERE card=? AND phase<>'void'")
 const annual=db.prepare("SELECT phase FROM m_trade WHERE card=? AND year=? AND offer='birthday' AND phase<>'void'")
 function wallet(m,t=Date.now()){
  const today=nowDay(t),year=+today.slice(0,4),month=+today.slice(5,7)
  const {balance,held}=totals.get(m.id)
  const birthday=annual.get(m.id,year)?.phase||(!m.month?'empty':m.month===month?'ready':'later')
  const expiry=nowDay(Date.UTC(year,month,0))
  const offers=[]
  if(birthday==='ready')offers.push({id:'birthday',...terms.birthday,expiry})
  if(balance>=terms.points.points)offers.push({id:'points',...terms.points})
  return {balance,held,birthday,month:m.month,year,expiry,offers}
 }
 function quote(m,b,gross,t=Date.now()){
  if(!b.member&&!b.offer)return {value:0,total:gross}
  if(!m||b.member!==tag(m.id))fail(409,'请重新打开会员卡，核对权益')
  const offer=b.offer??''
  if(!['','points','birthday'].includes(offer))fail(400,'每单只能用一种优惠')
  const w=wallet(m,t),use=w.offers.find(o=>o.id===offer)
  if(offer&&!use)fail(409,'优惠已变动，请重新选券')
  if(use&&gross<use.min)fail(409,'未达到优惠金额，请重新选券')
  const value=use?.save||0
  return {card:m.id,offer,value,spent:use?.points||0,year:w.year,total:gross-value}
 }
 function hold(oid,q){
  if(q.card)db.prepare("INSERT INTO m_trade(oid,card,offer,year,value,spent,phase) VALUES (?,?,?,?,?,?,'hold')").run(oid,q.card,q.offer,q.year,q.value,q.spent)
 }
 function revise(o,gross){
  const m=trade.get(o.id)
  if(m?.offer&&gross<terms[m.offer].min)fail(409,'改后不满足用券门槛，请保留原单或撤单退券')
  return gross-(m?.value||0)
 }
 function settle(o){
  const m=trade.get(o.id)
  if(!m)return
  const remain=o.total-o.refunded
  const phase=o.stage==='cancelled'||o.paid&&remain<=0?'void':o.paid?'paid':'hold'
  const earned=phase==='paid'?Math.floor(remain/100):0
  db.prepare('UPDATE m_trade SET phase=?,earned=? WHERE oid=?').run(phase,earned,o.id)
 }
 function receipt(oid){
  const m=trade.get(oid)
  if(!m)return null
  return {offer:m.offer,title:terms[m.offer]?.name||'',value:m.value,earned:m.earned,spent:m.spent,phase:m.phase}
 }
 const valid="SELECT o.paid,o.stage,o.total,o.refunded,o.items,m.card,m.value,m.offer,m.spent FROM m_trade m JOIN orders o ON o.id=m.oid WHERE m.phase='paid' AND o.paid IS NOT NULL AND o.total>o.refunded AND o.stage<>'cancelled'"
 const parse=rows=>rows.map(r=>({...r,items:JSON.parse(r.items)}))
 function history(id,limit=12){
  return parse(db.prepare(valid+' AND m.card=? ORDER BY o.paid DESC,o.id DESC LIMIT ?').all(id,limit))
 }
 function report(from,to){
  return parse(db.prepare(valid+' AND o.paid>=? AND o.paid<? ORDER BY o.paid').all(from,to))
 }
 function account(id){
  const days=db.prepare("SELECT COUNT(DISTINCT date(o.paid/1000,'unixepoch','+8 hours')) n FROM m_trade m JOIN orders o ON o.id=m.oid WHERE m.phase='paid' AND m.card=?").get(id).n
  const recent=db.prepare('SELECT o.code,o.created,o.paid,o.total,o.refunded,m.earned,m.spent,m.offer,m.phase,m.value FROM m_trade m JOIN orders o ON o.id=m.oid WHERE m.card=? ORDER BY o.id DESC LIMIT 12').all(id)
  return {days,recent}
 }
 function restored(){
  db.exec('INSERT OR IGNORE INTO m_card(id,joined) SELECT id,joined FROM x_member; UPDATE x_inbox SET hidden=1; UPDATE x_member SET transfer=NULL,expires=NULL')
 }
 return {wallet,quote,hold,revise,settle,receipt,history,report,account,restored}
}
