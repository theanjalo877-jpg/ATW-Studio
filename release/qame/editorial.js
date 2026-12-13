/*! © 2026 Anjalo Theophine Wilson · All Rights Reserved */
document.addEventListener("DOMContentLoaded",(()=>{const e=document.querySelector(".lamp");const t=document.getElementById("evening-menu");e.addEventListener("click",(()=>{const n=e.getAttribute("aria-pressed")!=="true";e.setAttribute("aria-pressed",String(n));t.hidden=!n;document.body.classList.toggle("lamp-lit",n)}))}));
