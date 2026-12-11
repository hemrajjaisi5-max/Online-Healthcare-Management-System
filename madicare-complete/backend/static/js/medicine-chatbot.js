(() => {
"use strict";
const launch=document.getElementById("medBotLaunch"),panel=document.getElementById("medBotPanel"),close=document.getElementById("medBotClose"),form=document.getElementById("medBotForm"),input=document.getElementById("medBotInput"),messages=document.getElementById("medBotMessages");
if(!launch||!panel||!form||!input||!messages)return;
function add(text,who){const el=document.createElement("div");el.className="med-bot-message "+who;el.textContent=text;messages.appendChild(el);messages.scrollTop=messages.scrollHeight;return el;}
launch.addEventListener("click",()=>{panel.hidden=!panel.hidden;launch.setAttribute("aria-expanded",String(!panel.hidden));if(!panel.hidden)input.focus();});
close.addEventListener("click",()=>{panel.hidden=true;launch.setAttribute("aria-expanded","false");});
function clean(v){return Array.isArray(v)?v.filter(Boolean).slice(0,2).join(" "):String(v||"");}
function field(obj,names){for(const n of names){const v=clean(obj[n]);if(v)return v;}return "";}
function trim(v){v=String(v||"").replace(/\s+/g," ").trim();return v.length>520?v.slice(0,520)+"…":v;}
form.addEventListener("submit",async e=>{
e.preventDefault();const name=input.value.trim();if(!name)return;add(name,"user");input.value="";
const q=name.toLowerCase();
const loading=add("Looking up official medicine-label information…","bot");
if(/dose|dosage|how many|how much|take together|mix medicines|interaction/.test(q)){loading.textContent="I can't calculate a dose or decide whether medicines are safe to combine. Follow the prescription label and ask a doctor or pharmacist. If you may have taken the wrong medicine or too much, seek urgent local medical advice.";return;}
try{
const terms=name.replace(/[^a-zA-Z0-9 -]/g," ").trim();
const search=encodeURIComponent('openfda.brand_name:"'+terms+'" OR openfda.generic_name:"'+terms+'"');
const res=await fetch("https://api.fda.gov/drug/label.json?search="+search+"&limit=1",{headers:{"Accept":"application/json"}});
if(!res.ok)throw new Error(res.status===404?"notfound":"network");
const data=await res.json(),r=(data.results||[])[0];loading.remove();
if(!r){add("No matching official label was found. Check the spelling or try the generic name. A pharmacist can confirm the correct medicine information.","bot");return;}
const o=r.openfda||{};
const parts=[
["Medicine",field(o,["brand_name","generic_name"])||name],
["Generic name",field(o,["generic_name"])],
["General purpose",trim(field(r,["purpose"]))],
["Labeled uses",trim(field(r,["indications_and_usage","indications"]))],
["Important label warnings",trim(field(r,["warnings","warnings_and_cautions","boxed_warning"]))],
["Listed side effects",trim(field(r,["adverse_reactions"]))]
].filter((p,i)=>p[1]&&(i===0||p[1].toLowerCase()!==parts?.[0]?.[1]?.toLowerCase()));
const answer=parts.map(p=>p[0]+": "+p[1]).join("\n\n");
add(answer,"bot");
add("This label may not cover every brand, country, or patient situation. I have not checked whether this medicine is suitable for you or interacts with another medicine. Ask a doctor or pharmacist before taking it. I won't provide a personal dose.","bot");
}catch(err){loading.textContent=err.message==="notfound"?"No matching official label was found. Check the spelling or try the generic name.":"I couldn't reach the medicine information service right now. Please try again later or ask a pharmacist.";}
});
})();