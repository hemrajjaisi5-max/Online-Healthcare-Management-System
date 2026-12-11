(() => {
"use strict";
const launch=document.getElementById("medBotLaunch"),panel=document.getElementById("medBotPanel"),close=document.getElementById("medBotClose"),form=document.getElementById("medBotForm"),input=document.getElementById("medBotInput"),messagesEl=document.getElementById("medBotMessages");
if(!launch||!panel||!form||!input||!messagesEl)return;
const history=[];
function add(text,who){const el=document.createElement("div");el.className="med-bot-message "+who;el.textContent=text;messagesEl.appendChild(el);messagesEl.scrollTop=messagesEl.scrollHeight;return el;}
function toggle(open){panel.hidden=!open;launch.setAttribute("aria-expanded",String(open));if(open)input.focus();}
launch.addEventListener("click",()=>toggle(panel.hidden));
close.addEventListener("click",()=>toggle(false));
form.addEventListener("submit",async event=>{
event.preventDefault();const message=input.value.trim();if(!message)return;
input.value="";add(message,"user");history.push({role:"user",content:message});
const pending=add("Thinking…","bot");const send=form.querySelector("button");send.disabled=true;input.disabled=true;
try{
const response=await fetch("/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({messages:history.slice(-10)})});
const data=await response.json();
if(!response.ok)throw new Error(data.error||"The assistant could not reply.");
const answer=String(data.reply||"").trim();if(!answer)throw new Error("No reply received.");
pending.textContent=answer;history.push({role:"assistant",content:answer});
}catch(error){pending.textContent=error.message||"Something went wrong. Please try again.";history.pop();}
finally{send.disabled=false;input.disabled=false;input.focus();}
});
})();