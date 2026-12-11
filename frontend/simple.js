(function () {
 var frame=document.getElementById('simple-frame'),button=document.getElementById('simple-fullscreen'),status=document.getElementById('simple-status'),last='',url;
 if(button){button.onclick=function(){var el=document.documentElement,fn=el.requestFullscreen||el.webkitRequestFullscreen||el.webkitRequestFullScreen||el.mozRequestFullScreen||el.msRequestFullscreen;if(fn){try{fn.call(el);}catch(e){status.innerHTML='Use browser fullscreen (F11)';}}else{status.innerHTML='Use browser fullscreen (F11)';}};}
 if(!frame){return;}
 url=frame.getAttribute('data-url');
 function size(){var w=document.documentElement.clientWidth||document.body.clientWidth,h=window.innerHeight||document.documentElement.clientHeight,divs=frame.getElementsByTagName('div'),i;document.body.style.fontSize=Math.max(12,Math.min(24,w/80,h/40))+'px';for(i=0;i<divs.length;i++){if(divs[i].className==='clock'){divs[i].style.fontSize=Math.max(36,Math.min(h*0.2,w/4))+'px';}}}
 function request(){var xhr;try{xhr=new XMLHttpRequest();}catch(e){try{xhr=new ActiveXObject('Microsoft.XMLHTTP');}catch(ignore){return;}}
 xhr.onreadystatechange=function(){if(xhr.readyState!==4){return;}var code=0;try{code=xhr.status;}catch(ignore){}if(code===401||code===404){window.location.href='/simple';return;}if(code===200){if(xhr.responseText!==last){frame.innerHTML=xhr.responseText;last=xhr.responseText;size();}status.innerHTML='';var meta=document.getElementById('simple-refresh');if(meta&&meta.parentNode){meta.parentNode.removeChild(meta);}}else{status.innerHTML='Reconnecting...';}window.setTimeout(request,1000);};
 try{xhr.open('GET',url+'&_='+new Date().getTime(),true);xhr.send(null);}catch(e){status.innerHTML='Reconnecting...';window.setTimeout(request,3000);}}
 size();window.onresize=size;window.setTimeout(request,1000);
}());
