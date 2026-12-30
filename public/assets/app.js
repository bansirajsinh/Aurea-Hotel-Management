import {$,$$,icon,state,api,services,image,money,esc,ordered,dialog,close,formAction,submit,field,isStaff,empty,top,toast,bookingDates,statusBadge,showReceipt} from './core.js'
import {finder,wireFinder,card,results,openOffer,saved} from './search.js'
import {desk} from './desk.js'
import {reschedule} from './core.js'

const main=$('main')
const routes={home:'Home',...Object.fromEntries(Object.entries(services).map(([key,v])=>[key,v[0]]))}
function header() {
 const name=state.user?.name.split(' ')[0]
 $('#nav').innerHTML=Object.entries(routes).map(([key,label])=>`<a href="#${key}" ${state.route===key?'aria-current="page"':''}>${label}</a>`).join('')+'<a class="mobile" href="#contact">Contact us</a>'
 $('#account').innerHTML=`<a class="my-link" aria-label="${isStaff()?'Front desk':'My bookings'}" href="#${isStaff()?'desk':'bookings'}">${icon(isStaff()?'layout-dashboard':'calendar-check',19)}<span>${isStaff()?'Front desk':'My bookings'}</span></a>
 <a href="#saved" aria-label="Saved favourites" class="favourites ${saved().length?'filled':''}">${icon('heart',19)}</a>
 <button class="primary sign" data-account>${icon('user-round',17)}<span>${esc(isStaff()?'Staff':name||'Sign in')}</span></button>
 <button class="mobile round" aria-label="Open menu" aria-controls="nav" aria-expanded="false" data-menu>${icon('menu',23)}</button>`
}
function auth(newUser=false,after=null){
 dialog(`<div class="pad"><span class="eyebrow">Auréa</span><h2 id="dialogTitle">${newUser?'Create account':'Welcome back'}</h2>
 <p>${newUser?'Save your details and manage reservations.':'Sign in to manage your bookings.'}</p><form>
 ${newUser?field('Full name','name','text','','maxlength="100" autocomplete="name" autofocus'):''}
 ${field('Email address','email','email','','maxlength="190" autocomplete="email"')}
 <label class="field">Password<span class="password"><input name="password" type="password" required minlength="8" maxlength="72" placeholder="At least 8 characters" autocomplete="${newUser?'new':'current'}-password"><button type="button" aria-label="Show password" data-show>${icon('eye')}</button></span></label>
 ${submit(newUser?'Create account':'Sign in')}</form>
 <p class="switch">${newUser?'Already a member?':'New to Auréa?'} <button class="link" data-switch>${newUser?'Sign in':'Create account'}</button></p></div>`)
 $('[data-switch]').onclick=()=>auth(!newUser,after)
 $('[data-show]').onclick=e=>{
  const input=$('[name=password]')
  const hidden=input.type==='password'
  input.type=hidden?'text':'password'
  e.currentTarget.innerHTML=icon(hidden?'eye-off':'eye')
  e.currentTarget.setAttribute('aria-label',hidden?'Hide password':'Show password')
 }
 formAction($('#modal form'),async data=>{
  await api(newUser?'register':'login',data)
  Object.assign(state,await api('init'))
  close()
  header()
  if(after)after()
  else if(isStaff())go('desk')
  else if(['desk','bookings'].includes(state.route))render()
  else toast('Signed in as '+state.user.name)
 })
}
function account(){
 if(!state.user)return auth()
 dialog(`<div class="pad"><span class="eyebrow">${isStaff()?'Staff':'My account'}</span><h2 id="dialogTitle">${esc(state.user.name)}</h2><p>${esc(state.user.email)}</p>
 <div class="account-links">${isStaff()?'<a href="#desk" data-close>Front desk</a>':'<a href="#bookings" data-close>My bookings</a>'}
 <a href="#saved" data-close>Saved favourites ${icon('heart')}</a><a href="#contact" data-close>Contact us ${icon('mail')}</a>
 <button data-logout>Sign out ${icon('log-out')}</button></div></div>`)
 $('[data-logout]').onclick=async()=>{
  try{
   await api('logout')
   close()
   state.user=null
   state.bookings=[]
   go('home')
   toast('Signed out')
  }catch(e){toast(e.message)}
 }
}

const slides=[
 ['coast','Where time','slows down.','A beachfront retreat on the quiet shores of South Goa.','An infinity pool overlooking the Arabian Sea at sunset'],
 ['ocean','Wake up','by the sea.','Step out onto your private balcony above the palms.','A sunlit suite with open doors to the ocean'],
 ['tide','A table','at sunset.','Coastal flavours and candlelight, just steps from the water.','A seaside dinner table at dusk']
]
function home(){
 main.innerHTML=`<section class="hero" aria-label="Resort highlights" aria-roledescription="carousel">
 <div class="backdrops">${slides.map(([img,,,,alt],i)=>`<img class="${i===0?'active':''}" src="${image(img)}" alt="${alt}" fetchpriority="${i?'low':'high'}">`).join('')}</div>
 <div class="wrap hero-body">
 <div class="hero-copy"><span class="location">${icon('map-pin',16)} South Goa, India</span>
 <div id="slide-text" aria-live="polite"></div></div>
 <div class="carousel"><span class="counter">01</span><div class="track"><i></i></div><span>03</span>
 <button class="round" data-prev aria-label="Previous slide">${icon('arrow-left',21)}</button><button class="round" data-next aria-label="Next slide">${icon('arrow-right',21)}</button></div>
 </div></section>
 <div class="wrap float">${finder('rooms')}</div>
 <section class="wrap section rooms"><div class="section-head"><div><div class="eyebrow">Stay with us</div><h2>Rooms &amp; Suites</h2></div><a href="#rooms" class="link underline">View all rooms ${icon('arrow-right',19)}</a></div>
 <div class="cards">${ordered('rooms').slice(0,3).map(o=>card(o)).join('')}</div></section>
 <section class="discover"><div class="wrap section"><div class="eyebrow">Beyond your stay</div><h2>Discover Auréa</h2>
 <div class="cards">${[['dining','tide'],['events','pavilion'],['transfers','car']].map(([key,img])=>`<a class="experience" href="#${key}"><img src="${image(img)}" loading="lazy" alt=""><span>${services[key][0]} ${icon('arrow-up-right',26)}</span></a>`).join('')}</div></div></section>`
 let i=0
 function slide(step){
   i=(i+step+slides.length)%slides.length
   $$('.backdrops img').forEach((img,j)=>img.classList.toggle('active',i===j))
   $('.counter').textContent='0'+(i+1)
   $('.track').dataset.index=i
   const [,a,b,desc]=slides[i]
   $('#slide-text').innerHTML=`<h1>${a}<br><em>${b}</em></h1><p>${desc}</p>`
 }
 slide(0)
 $('[data-prev]').onclick=()=>slide(-1)
 $('[data-next]').onclick=()=>slide(1)
 wireFinder('rooms',()=>go('rooms'))
}
function listing(kind){
 const service=services[kind]
 main.innerHTML=`<section class="wrap page">${top('Auréa · South Goa',service[0],service[2])}${finder(kind)}<div id="results" aria-live="polite"></div></section>`
 wireFinder(kind,()=>results(kind))
 results(kind)
}
async function bookings(){
 const {bookings}=await api('mine')
 if(state.route!=='bookings')return
 state.bookings=bookings
 main.innerHTML=`<section class="wrap page">${top('My account','My bookings')}
 <div class="reservation-list">${bookings.map((b,i)=>`<article class="reservation"><img src="${image(b.offer)}" alt=""><div>
 <div class="meta">${statusBadge(b)} ${b.ref}</div><h3>${esc(b.name)}</h3><p>${bookingDates(b)} · ${b.guests} guest(s)</p>
 <strong>${money(b.amount)} ${b.paid_at?'· Paid':b.amount && b.status!=='Cancelled'?'· Pay at resort':''}</strong></div>
 <div class="stack"><button class="outline" data-receipt="${i}">${icon('printer')} ${b.paid_at?'Receipt':'Details'}</button>
 ${b.status==='Confirmed'&&!b.paid_at&&b.arrival>=state.today?`<button class="outline" data-move="${i}">Change dates</button><button class="link danger" data-cancel="${i}">Cancel booking</button>`:''}</div></article>`).join('') || empty('No bookings yet','<a class="link" href="#rooms">Explore available rooms →</a>')}</div></section>`
 $$('[data-move]').forEach(btn=>btn.onclick=()=>reschedule(bookings[btn.dataset.move],render))
 $$('[data-receipt]').forEach(btn=>btn.onclick=()=>showReceipt(bookings[btn.dataset.receipt]))
 $$('[data-cancel]').forEach(btn=>btn.onclick=()=>{
   const b=bookings[btn.dataset.cancel]
   dialog(`<div class="pad"><h2 id="dialogTitle">Cancel booking?</h2><p>${esc(b.name)} · ${bookingDates(b)}</p><p>This releases your reservation immediately.</p><form>${submit('Yes, cancel booking','x')}</form><button class="link wide" data-close>Keep my booking</button></div>`)
   formAction($('#modal form'),async()=>{await api('change',{ref:b.ref,action:'cancel'});close();toast('Booking cancelled');render()})
 })
}
function info(about){
 main.innerHTML=`<section class="wrap page split"><img src="${image(about?'grove':'garden')}" alt=""><div>
 ${about?`${top('South Goa, India','Our resort','Eleven rooms, suites and villas sit among the palms overlooking the Arabian Sea. Start with breakfast by the pool and finish with a table on the terrace.')}
 <p>Check-in is from 2 pm and check-out is by 11 am. Breakfast, Wi-Fi and pool access are included with every stay. Our team can arrange an airport car or help plan a celebration.</p>
 <a href="#contact" class="primary">Contact the resort ${icon('arrow-right')}</a>`:
 `${top('Guest services','Contact us','Send your question or special request to our front desk.')}<form>${field('Your name','name','text',state.user?.name,'maxlength="100"')}${field('Email address','email','email',state.user?.email,'maxlength="190"')}<label class="field">Message<textarea name="message" required maxlength="1500" rows="4"></textarea></label>${submit('Send message','mail')}</form>`}
 </div></section>`
 if(!about)formAction($('form',main),async data=>{
   await api('contact',data)
   $('form',main).innerHTML=empty('Message received','<p>Your message is now in the front desk inbox.</p>','circle-check')
 })
}
function go(route){
 if(location.hash==='#'+route)render()
 else location.hash=route
}
async function render(){
 const path=location.hash.slice(1)||'home'
 if(path==='content'){main.focus();return}
 if($('#modal').open)close()
 state.route=path
 header()
 $('#nav').classList.remove('open')
 document.title=(routes[path]||({desk:'Front desk',bookings:'My bookings',contact:'Contact',saved:'Saved',about:'Our resort'}[path]||'Home'))+' · Auréa Resort & Spa'
 window.scrollTo(0,0)
 main.innerHTML='<div class="loading">Just a moment…</div>'
 try {
  if(Object.hasOwn(services,path))listing(path)
  else if(['bookings','desk'].includes(path)){
    if(!state.user || path==='desk'&&!isStaff()){
      main.innerHTML=`<div class="wrap page">${empty(path==='desk'?'Staff sign-in':'My bookings',`<p>${state.user?'Sign out and use a staff account.':'Sign in to continue.'}</p><button class="primary" data-account>${state.user?'My account':'Sign in'}</button>`,'user-round')}</div>`
      if(!state.user)auth()
    } else if(path==='desk'||isStaff()) await desk()
    else await bookings()
  }else if(path==='saved'){
    const list=state.offers.filter(o=>saved().includes(o.code)&&Number(o.active))
    main.innerHTML=`<section class="wrap page">${top('On this device','Saved favourites')}${list.length?`<div class="cards">${list.map(o=>card(o)).join('')}</div>`:empty('Your favourites are empty','<a class="link" href="#rooms">Explore rooms →</a>','heart')}</section>`
  }else if(['about','contact'].includes(path))info(path==='about')
  else home()
 }catch(e){failed(e)}
}
function failed(e){
 main.innerHTML=`<section class="wrap page">${empty('We couldn’t load this page',`<p>${esc(e.message)}</p><button class="primary" data-retry>Try again</button>`,'info')}</section>`
 $('[data-retry]').onclick=start
}
document.addEventListener('click',e=>{
 const target=e.target.closest('button,a')
 const pop=$('.popover')
 if(pop&&!e.target.closest('.party')){pop.hidden=true;$('.guests').setAttribute('aria-expanded','false')}
 if(!e.target.closest('header'))$('#nav').classList.remove('open')
 if(!target)return
 const data=target.dataset
 if('close' in data)close()
 if('menu' in data)target.setAttribute('aria-expanded',String($('#nav').classList.toggle('open')))
 if('account' in data)account()
 if('details' in data)openOffer(data.details,auth)
 if('save' in data){
   const set=new Set(saved())
   const added=!set.has(data.save)
   if(added)set.add(data.save)
   else set.delete(data.save)
   try{localStorage.setItem('aurea.saved',JSON.stringify([...set]))}catch{return toast('Enable browser storage to save favourites.')}
   target.setAttribute('aria-pressed',String(added))
   $('.favourites')?.classList.toggle('filled',set.size>0)
   if(state.route==='saved')render()
   toast(added?'Saved to favourites on this device':'Removed from favourites')
 }
 if('search' in data){e.preventDefault();go(data.search)}
 if(target.matches('a[href^="#"]')&&target.hash===location.hash&&!('search' in data)){e.preventDefault();render()}
})
$('#modal').onclick=e=>{
 if(e.target!==$('#modal'))return
 const r=e.target.getBoundingClientRect()
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()
}
window.addEventListener('hashchange',render)
async function start(){
 try{ Object.assign(state,await api('init'));await render() }catch(e){failed(e)}
}
start()
