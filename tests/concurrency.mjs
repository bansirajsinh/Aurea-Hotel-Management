import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
async function request(port,op,data={},cookie=''){
 const res=await fetch('http://127.0.0.1:'+port+'/api/index.php',{method:'POST',headers:{'Content-Type':'application/json','X-Aurea':'1',cookie},body:JSON.stringify({op,...data})})
 const value=await res.json()
 return {status:res.status,value,cookie:res.headers.get('set-cookie')?.split(';')[0]}
}
const {cookie,status}=await request(8174,'register',{name:'Parallel test',email:randomUUID()+'@example.org',password:randomUUID()})
assert.equal(status,200)
const {today}= (await request(8174,'init')).value
const arrival=new Date(Date.parse(today)+36*86400000).toISOString().slice(0,10)
const booking={kind:'events',offer:'pavilion',arrival,guests:70,slot:'10:00',amount:125000}
const attempts=await Promise.all([8174,8175].map(port=>request(port,'reserve',booking,cookie)))
assert.deepEqual(attempts.map(r=>r.status).sort(),[200,409])
const ref=attempts.find(r=>r.status===200).value.booking.ref
assert.equal((await request(8174,'change',{ref,action:'cancel'},cookie)).status,200)
console.log('PASS simultaneous venue requests on independent PHP servers, exactly one confirmation')
