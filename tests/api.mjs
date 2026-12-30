// Use only against a separate throwaway test DB started on 8174.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
const url='http://127.0.0.1:8174/api/index.php'
function client(){
 let cookie=''
 return async (op,data={},status=200)=>{
  const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json','X-Aurea':'1',cookie},body:JSON.stringify({op,...data})})
  if(res.headers.has('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0]
  const v=await res.json()
  assert.equal(res.status,status,op+' '+status+' '+(v.error||res.status))
  return v
 }
}
const admin=client(),guest=client(),other=client()
const email=randomUUID()+'@example.com',password=randomUUID()
const {today,offers}=await guest('init')
const add=n=>new Date(Date.parse(today)+n*86400000).toISOString().slice(0,10)
assert.equal(offers.length,10)
assert.equal((await fetch(url,{method:'POST'})).status,403)
await guest('mine',{},401)
await guest('register',{name:'Test guest',email,password,role:'staff'})
await guest('desk',{},403)
await guest('upkeep',{},403)
await other('login',{email,password:'incorrect!'},401)
await other('register',{name:'Other',email:randomUUID()+'@example.com',password})
await admin('login',{email:process.env.ADMIN_EMAIL,password:process.env.ADMIN_PASSWORD})
const stay={kind:'rooms',offer:'villa',quantity:2,guests:4,arrival:today,departure:add(2),amount:98000}
await guest('reserve',{...stay,amount:10},409)
await guest('reserve',{...stay,guests:12},409)
await guest('availability',{...stay,arrival:'2026-02-31'},422)
await guest('availability',{...stay,departure:today},422)
const {booking}=await guest('reserve',stay)
assert.equal(booking.amount,98000)
const ref=booking.ref
await other('change',{ref,action:'cancel'},404)
await guest('change',{ref,action:'pay',method:'UPI'},403)
assert.equal((await other('mine')).bookings.length,0)
assert.equal((await guest('availability',{...stay,arrival:add(1)})).available.villa,undefined)
assert.equal((await guest('availability',{...stay,arrival:add(2),departure:add(3)})).available.villa,2)
await other('reserve',stay,409)
await guest('change',{ref,action:'reschedule',arrival:add(3)})
assert.equal((await guest('availability',stay)).available.villa,2)
assert.equal((await guest('availability',{...stay,arrival:add(4),departure:add(6)})).available.villa,undefined)
const moved=(await other('reserve',stay)).booking
await guest('change',{ref,action:'reschedule',arrival:today},409)
assert.equal((await guest('mine')).bookings[0].arrival,add(3))
await other('change',{ref:moved.ref,action:'cancel'})
await guest('change',{ref,action:'cancel'})
assert.equal((await guest('availability',stay)).available.villa,2)
console.log('PASS user isolation, inventory, pricing, boundaries and cancellation')
const b=(await other('reserve',stay)).booking
const update=(action,status)=>admin('change',{ref:b.ref,action,method:'Card'},status)
await update('checkin')
await update('complete',409)
await update('pay')
await update('pay',409)
await update('complete')
const desk=await admin('desk')
assert.equal(desk.units.filter(u=>u.offer==='villa'&&u.upkeep==='Cleaning').length,2)
for(const label of ['301','302'])await admin('upkeep',{label,upkeep:'Ready'})
console.log('PASS check-in, payment, check-out and housekeeping')
for(const [kind,code,slot] of [['dining','tide','09:30'],['events','terrace','17:00'],['transfers','mopa','12:00']]){
 const o=offers.find(o=>o.code===code)
 const data={kind,offer:code,slot,guests:2,arrival:add(1),amount:o.rate,notes:'Test pickup'}
 const count=(await guest('availability',data)).available[code]
 const {booking}=await guest('reserve',data)
 assert.equal((await guest('availability',data)).available[code]||0,count-1)
 await guest('change',{ref:booking.ref,action:'cancel'})
 console.log('PASS '+kind)
}
await admin('offer',{offer:'family',rate:19000,active:0})
assert.equal((await guest('init')).offers.length,9)
await admin('offer',{offer:'family',rate:19500,active:1})
await guest('contact',{name:'Test guest',email,message:'Enquiry'})
const m=(await admin('desk')).messages.find(m=>m.email===email)
await admin('resolve',{id:m.id,resolved:1})
await guest('logout')
await guest('mine',{},401)
console.log('PASS control over rates, listings, inbox and session revocation')
