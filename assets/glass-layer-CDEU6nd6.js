import{a as Dt,j as Ka,F as sa}from"./index-BNRbxoJ9.js";import{a as Ke}from"./motion-C6XL_knx.js";const ss=["TopLeft","TopRight","BottomRight","BottomLeft"];function ns(o,e,l){const u=o.borderTopLeftRadius;return!u.includes("%")&&!u.includes(" ")&&u===o.borderTopRightRadius&&u===o.borderBottomRightRadius&&u===o.borderBottomLeftRadius?Math.min(parseFloat(u)||0,e/2,l/2):ss.map(c=>{const[d="0",y=d]=o[`border${c}Radius`].split(" ");return{x:Math.max(0,fo(d,e)),y:Math.max(0,fo(y,l))}})}const Ja=o=>typeof o=="number"?o>0:o.some(e=>e.x>0&&e.y>0),rs=(o,e)=>typeof o=="number"?Math.max(0,o-e):o.map(l=>({x:Math.max(0,l.x-e),y:Math.max(0,l.y-e)})),qo=o=>!!o&&o!=="transparent"&&!/rgba\(.*,\s*0\)$/.test(o)&&!/\/\s*0\)$/.test(o);function $t(o,e){const l=[];let u=0,c=0;for(let d=0;d<o.length;d++){const y=o[d];y==="("?u++:y===")"?u--:y===e&&u===0&&(l.push(o.slice(c,d)),c=d+1)}return l.push(o.slice(c)),l.map(d=>d.trim()).filter(Boolean)}const fo=(o,e)=>o.endsWith("%")?e*parseFloat(o)/100:parseFloat(o)||0;function To(o,e){if(!o)return e/2;const l=/^calc\(([-\d.]+)% ([+-]) ([\d.]+)px\)$/.exec(o);return l?e*Number(l[1])/100+(l[2]==="-"?-1:1)*Number(l[3]):/^-?[\d.]/.test(o)?fo(o,e):o==="left"||o==="top"?0:o==="right"||o==="bottom"?e:e/2}function pa(o,e,l){let[u,c,d,y]=$t(o," ");return y?[u==="right"?e-To(c,e):To(c,e),d==="bottom"?l-To(y,l):To(y,l)]:((u==="top"||u==="bottom"||c==="left"||c==="right")&&([u,c]=[c,u]),[To(u,e),To(c,l)])}const Pa=new WeakMap;function Bo(o,e=""){const l=Pa.get(o);if(l&&l.key===e)return l.ok;let u=!1;try{const c=document.createElement("canvas");c.width=c.height=1;const d=c.getContext("2d",{willReadFrequently:!0});d&&(d.drawImage(o,0,0,1,1),d.getImageData(0,0,1,1),u=!0)}catch{}return Pa.set(o,{key:e,ok:u}),u}const la=new WeakMap;function ga(o,e){if(o.complete)return o.naturalWidth>0;if(!e)return!1;let l=la.get(o);if(!l){const u=l=new Set;la.set(o,u),o.addEventListener("load",()=>{la.delete(o),u.forEach(c=>c())},{once:!0})}return l.add(e),!1}const is=o=>{try{const e=new URL(o,location.href);return e.protocol==="data:"||e.protocol==="blob:"||e.origin===location.origin}catch{return!1}},ta=new Map;function Qa(o){let e=ta.get(o);return e||(ta.size>200&&ta.clear(),e=new Image,is(o)||(e.crossOrigin="anonymous"),e.decoding="async",e.src=o,ta.set(o,e)),e}function Da(o,e,l,u,c,d,y){const M=y.objectFit;let A=c.w,E=c.h;if(M!=="fill"){const P=Math.min(c.w/l,c.h/u),_=M==="cover"?Math.max(c.w/l,c.h/u):M==="none"?1:M==="scale-down"?Math.min(1,P):P;A=l*_,E=u*_}const[m,b]=pa(y.objectPosition,c.w-A,c.h-E),C=Ja(d)||A>c.w+.5||E>c.h+.5;C&&(o.save(),o.beginPath(),o.roundRect(c.x,c.y,c.w,c.h,d),o.clip()),o.drawImage(e,c.x+m,c.y+b,A,E),C&&o.restore()}const za=new WeakMap;let Oa=!1;function ls(o,e,l,u,c,d){if(Oa)return;const y=`${l}|${d}|${Math.round(u.w)}x${Math.round(u.h)}`;let M=za.get(e);if(!M||M.key!==y){const A=e.cloneNode(!0),E=[e,...e.querySelectorAll("*")],m=[A,...A.querySelectorAll("*")];E.forEach((C,P)=>{const _=getComputedStyle(C),Z=m[P];Z.removeAttribute("class"),Z.style.fill=_.fill,Z.style.stroke=_.stroke,Z.style.animation="none"}),A.setAttribute("xmlns","http://www.w3.org/2000/svg"),A.setAttribute("width",String(u.w)),A.setAttribute("height",String(u.h)),A.style.color=l;const b=new Image;b.src=`data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(A))}`,M={key:y,image:b},za.set(e,M)}ga(M.image,c)&&(Bo(M.image)?o.drawImage(M.image,u.x,u.y,u.w,u.h):Oa=!0)}function Ia(o,e){const l=[];for(const u of o){const c=$t(u," "),d=[];for(;c.length&&/^-?[\d.]+(%|px)$/.test(c[c.length-1]);)d.unshift(c.pop());if(!c.length)continue;const y=c.join(" ").replace(/currentcolor/gi,e);d.length||l.push({color:y,at:null,px:!1});for(const M of d)l.push({color:y,at:parseFloat(M),px:M.endsWith("px")})}return l.length>1?l:null}function Za(o,e){var _;const l=/^url\((['"]?)(.*)\1\)$/.exec(o);if(l)return{kind:"url",src:l[2]};const u=/^(repeating-)?(linear|radial)-gradient\(([\s\S]*)\)$/.exec(o);if(!u)return null;const c=!!u[1],d=$t(u[3],","),y=d[0]??"",M=y.replace(/\bin\s+[\w-]+(\s+\w+\s+hue)?/i,"").trim(),A=M===""&&y!=="";if(u[2]==="linear"){let Z=Math.PI,fe="",ue=A;if(/^to\s/.test(M)){const I=/top/.test(M)?"t":/bottom/.test(M)?"b":"",Se=/left/.test(M)?"l":/right/.test(M)?"r":"";I&&Se?fe=I+Se:Z={t:0,r:Math.PI/2,b:Math.PI,l:Math.PI*1.5}[I||Se]??Math.PI,ue=!0}else if(/^-?[\d.]+(deg|grad|rad|turn)$/.test(M)){const I=parseFloat(M);Z=M.endsWith("turn")?I*Math.PI*2:M.endsWith("grad")?I*Math.PI/200:M.endsWith("rad")?I:I*Math.PI/180,ue=!0}const k=Ia(ue?d.slice(1):d,e);return k&&{kind:"linear",repeating:c,stops:k,angle:Z,corner:fe}}const E=A||/^(circle|ellipse|closest-|farthest-|at\s|-?[\d.]+(px|%))/.test(M),[m="",b="center"]=E?M.split(/\s*\bat\s+/):[],C=m.match(/-?[\d.]+(px|%)/g)??[],P=Ia(E?d.slice(1):d,e);return P&&{kind:"radial",repeating:c,stops:P,circle:/circle/.test(m)||C.length===1,extent:((_=/(closest|farthest)-(side|corner)/.exec(m))==null?void 0:_[0])??"farthest-corner",size:C,at:b}}const oa=new Map;function cs(o){const e=o.backgroundImage,l=/currentcolor/i.test(e)?`${e}|${o.color}`:e;let u=oa.get(l);return u||(oa.size>300&&oa.clear(),u=$t(e,",").map(c=>Za(c,o.color)),oa.set(l,u)),u}function Ua(o){const e=/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/.exec(o);if(e)return`rgba(${e[1]}, ${e[2]}, ${e[3]}, 0)`;const l=/^([a-z-]+\([^/)]+?)\s*(\/[^)]*)?\)$/.exec(o);return l?`${l[1]} / 0)`:o}function Xa(o,e,l,u=1){const c=o.map(m=>m.at===null?null:m.px?m.at/Math.max(e,1e-6):m.at/100);c[0]===null&&(c[0]=0),c[c.length-1]===null&&(c[c.length-1]=1);for(let m=1;m<c.length;m++){if(c[m]===null){let b=m;for(;c[b]===null;)b++;const C=c[m-1],P=Math.max(c[b],C);for(let _=m;_<b;_++)c[_]=C+(P-C)*(_-m+1)/(b-m+1)}c[m]=Math.max(c[m],c[m-1])}let d=[];o.forEach((m,b)=>{const C=c[b],P=o[b-1],_=o[b+1],Z=!qo(m.color),fe=Z&&!!P&&qo(P.color),ue=Z&&!!_&&qo(_.color);fe&&d.push([C,Ua(P.color)]),ue&&d.push([C,Ua(_.color)]),!fe&&!ue&&d.push([C,m.color])});let y=d[0][0],M=d[d.length-1][0];const A=M-y;if(l&&A>1e-4){const m=Math.floor(-y/A),b=Math.ceil((u-y)/A)-m;if(b>200)return null;const C=d;d=[];for(let P=m;P<m+b;P++)for(const[_,Z]of C)d.push([_+P*A,Z]);y+=m*A,M=y+b*A}const E=Math.max(M-y,.02/Math.max(e,1e-6));return{from:y,to:y+E,stops:d.map(([m,b])=>[Math.min(1,Math.max(0,(m-y)/E)),b])}}function es(o,e,l,u){if(e.kind==="linear"){let _=e.angle;if(e.corner){const se=Math.atan2(u,l);_={tr:se,br:Math.PI-se,bl:Math.PI+se,tl:-se}[e.corner]??se}const Z=Math.sin(_),fe=Math.cos(_),ue=Math.abs(l*Z)+Math.abs(u*fe),k=Xa(e.stops,ue,e.repeating);if(!k)return;const I=se=>l/2+Z*ue*(se-.5),Se=se=>u/2-fe*ue*(se-.5),p=o.createLinearGradient(I(k.from),Se(k.from),I(k.to),Se(k.to));for(const[se,ie]of k.stops)p.addColorStop(se,ie);o.fillStyle=p,o.fillRect(0,0,l,u);return}const[c,d]=pa(e.at,l,u),y=[Math.abs(c),Math.abs(l-c)],M=[Math.abs(d),Math.abs(u-d)],A=e.extent.startsWith("closest")?Math.min:Math.max;let E=A(...y),m=A(...M);if(e.size.length?(E=fo(e.size[0],l),m=e.size[1]?fo(e.size[1],u):E):e.circle?E=m=e.extent.endsWith("corner")?Math.hypot(E,m):A(E,m):e.extent.endsWith("corner")&&(E*=Math.SQRT2,m*=Math.SQRT2),E<.01||m<.01)return;const b=Xa(e.stops,E,e.repeating,Math.hypot(Math.max(...y)/E,Math.max(...M)/m));if(!b)return;const C=Math.max(0,E*b.from),P=o.createRadialGradient(0,0,C,0,0,Math.max(E*b.to,C+.001));for(const[_,Z]of b.stops)P.addColorStop(_,Z);o.save(),o.translate(c,d),o.scale(1,m/E),o.fillStyle=P,o.fillRect(-c,-d*E/m,l,u*E/m),o.restore()}function hs(o,e,l,u,c){const d=cs(e),y=$t(e.backgroundSize,","),M=$t(e.backgroundPosition,","),A=$t(e.backgroundRepeat,",");for(let E=d.length-1;E>=0;E--){const m=d[E];if(!m)continue;let b=null,C=l.w,P=l.h;if(m.kind==="url"){if(b=Qa(m.src),!ga(b,c)||!Bo(b))continue;C=b.naturalWidth,P=b.naturalHeight}const _=y[E%y.length]??"auto";if(_==="cover"||_==="contain"){const F=(_==="cover"?Math.max:Math.min)(l.w/C,l.h/P);C*=F,P*=F}else{const[F="auto",T="auto"]=$t(_," "),Ne=C/P;F!=="auto"&&(C=fo(F,l.w)),T!=="auto"&&(P=fo(T,l.h)),b&&F!=="auto"&&T==="auto"&&(P=C/Ne),b&&F==="auto"&&T!=="auto"&&(C=P*Ne)}if(!(C>=.5&&P>=.5))continue;const[Z,fe]=pa(M[E%M.length]??"0% 0%",l.w-C,l.h-P),ue=A[E%A.length]??"repeat",[k,I=k]=ue.split(" "),Se=ue!=="repeat-y"&&k!=="no-repeat",p=ue!=="repeat-x"&&I!=="no-repeat",se=l.x+Z,ie=l.y+fe,ve=Se?Math.floor((u.x-se)/C):0,le=Se?Math.floor((u.x+u.w-se-.01)/C):0,ye=p?Math.floor((u.y-ie)/P):0,_e=p?Math.floor((u.y+u.h-ie-.01)/P):0;if(!((le-ve+1)*(_e-ye+1)>400))try{for(let F=ye;F<=_e;F++)for(let T=ve;T<=le;T++)o.save(),o.translate(se+T*C,ie+F*P),b?o.drawImage(b,0,0,C,P):es(o,m,C,P),o.restore()}catch{o.restore()}}}function us(o,e,l,u,c,d,y,M){const A=e.textContent??"";let E=A.replace(/\s+/g," ").trim();if(!E)return;M.selectNodeContents(e);const m=[...M.getClientRects()].filter(I=>I.width>.5);if(!m.some(y))return;const b=l.textTransform;b==="uppercase"?E=E.toLocaleUpperCase(d):b==="lowercase"?E=E.toLocaleLowerCase(d):b==="capitalize"&&(E=E.replace(/(^|\s)(\S)/g,(I,Se,p)=>Se+p.toUpperCase()));const C=l.direction==="rtl";o.font=`${l.fontStyle} ${l.fontWeight} ${l.fontSize} ${l.fontFamily}`,"letterSpacing"in o&&(o.letterSpacing=l.letterSpacing==="normal"?"0px":l.letterSpacing),o.direction=C?"rtl":"ltr",o.textAlign="left",o.fillStyle=l.color,o.textBaseline="alphabetic";const P=o.measureText("Hgİş"),_=P.fontBoundingBoxAscent,Z=P.fontBoundingBoxDescent,fe=o.measureText(" ").width,ue=E.split(" ");let k=0;m.forEach((I,Se)=>{let p="";if(Se===m.length-1)p=ue.slice(k).join(" ");else for(;k<ue.length;){const ve=p?`${p} ${ue[k]}`:ue[k];if(p&&o.measureText(ve).width>I.width+1)break;p=ve,k++}if(!p||!y(I))return;const se=Se===0&&!C&&/^\s/.test(A)&&I.width-o.measureText(p).width>fe*.5?fe:0,ie=I.top-c+(I.height-(_+Z))/2+_;o.fillText(p,I.left-u+se,ie)})}let Wt;function ds(o,e,l,u){const c=o.getTransform(),d=c.a,y=c.d,M=Math.max(0,Math.floor(e.x*d+c.e)),A=Math.max(0,Math.floor(e.y*y+c.f)),E=Math.min(o.canvas.width,Math.ceil((e.x+e.w)*d+c.e))-M,m=Math.min(o.canvas.height,Math.ceil((e.y+e.h)*y+c.f))-A;if(E<1||m<1)return;const b=Math.ceil(u*d*3);Wt??(Wt=document.createElement("canvas")),Wt.width=E+2*b,Wt.height=m+2*b;const C=Wt.getContext("2d");C&&(C.imageSmoothingEnabled=!1,C.drawImage(o.canvas,M,A,E,m,b,b,E,m),C.drawImage(Wt,b,b,1,m,0,b,b,m),C.drawImage(Wt,b+E-1,b,1,m,b+E,b,b,m),C.drawImage(Wt,0,b,E+2*b,1,0,0,E+2*b,b),C.drawImage(Wt,0,b+m-1,E+2*b,1,0,b+m,E+2*b,b),o.save(),o.beginPath(),o.roundRect(e.x,e.y,e.w,e.h,l),o.clip(),o.setTransform(1,0,0,1,0,0),o.globalAlpha=1,o.clearRect(M,A,E,m),o.filter=`blur(${u*d}px)`,o.drawImage(Wt,M-b,A-b),o.restore())}function fs(o,e){const l=o.maskImage||o.webkitMaskImage;if(!l||l==="none"||!l.includes("gradient(")||$t(l,",").length!==1)return null;const u=o.maskSize||"auto",c=o.maskPosition||"0% 0%";if(u!=="auto"&&u!=="auto auto"||!/^(0%|0px) (0%|0px)$/.test(c))return null;const y=/gradient\(\s*(to\s+(left|right)\s*,|(90|270|-90)deg)/.test(l)?e.w:e.h,M=l.replace(/calc\(\s*(-?[\d.]+)%\s*([+-])\s*([\d.]+)px\s*\)/g,(E,m,b,C)=>`${y*Number(m)/100+(b==="-"?-1:1)*Number(C)}px`);if(M.includes("calc("))return null;const A=Za(M,o.color);return A&&A.kind!=="url"?A:null}const ca=[];let $o=0;function ms(o,e,l,u){const c=o.getTransform(),d=Math.max(0,Math.floor(e.x*c.a+c.e)),y=Math.max(0,Math.floor(e.y*c.d+c.f)),M=Math.min(o.canvas.width,Math.ceil((e.x+e.w)*c.a+c.e))-d,A=Math.min(o.canvas.height,Math.ceil((e.y+e.h)*c.d+c.f))-y;if(M<1||A<1)return;const E=ca[$o]??(ca[$o]=[document.createElement("canvas"),document.createElement("canvas")]),m=E.map(P=>(P.width=M,P.height=A,P.getContext("2d"))),[b,C]=m;if(!b||!C)return void u();b.drawImage(o.canvas,d,y,M,A,0,0,M,A),o.save(),o.beginPath(),o.rect(e.x,e.y,e.w,e.h),o.clip(),$o++;try{u()}finally{$o--,o.restore()}C.drawImage(o.canvas,d,y,M,A,0,0,M,A);try{for(const[P,_]of[[b,"destination-out"],[C,"destination-in"]])P.globalCompositeOperation=_,P.setTransform(c.a,0,0,c.d,c.e-d+e.x*c.a,c.f-y+e.y*c.d),es(P,l,e.w,e.h),P.setTransform(1,0,0,1,0,0),P.globalCompositeOperation="source-over"}catch{return}o.save(),o.setTransform(1,0,0,1,0,0),o.globalAlpha=1,o.filter="none",o.clearRect(d,y,M,A),o.drawImage(E[0],d,y),o.globalCompositeOperation="lighter",o.drawImage(E[1],d,y),o.restore()}function ps(o,e){const l=o.position!=="static",u=(l||e)&&o.zIndex!=="auto"&&parseInt(o.zIndex,10)||0;return u?[u<0?0:3,u]:[l||o.opacity!=="1"||o.transform!=="none"||o.filter!=="none"||o.isolation==="isolate"||(o.backdropFilter||"none")!=="none"?2:1,0]}function gs(o,e){if(!o||o==="none")return null;const l=/^path\((?:[a-z-]+\s*,\s*)?["'](.*)["']\)$/s.exec(o);if(l){const Z=new Path2D;return Z.addPath(new Path2D(l[1]),new DOMMatrix().translate(e.x,e.y)),Z}const u=/^inset\((.*)\)$/s.exec(o);if(!u)return null;const[c,d=""]=u[1].split(/\s+round\s+/),y=(Z,fe)=>Z.endsWith("%")?parseFloat(Z)/100*fe:parseFloat(Z)||0,M=c.trim().split(/\s+/),A=y(M[0],e.h),E=y(M[1]??M[0],e.w),m=y(M[2]??M[0],e.h),b=y(M[3]??M[1]??M[0],e.w),C=Math.max(0,e.w-b-E),P=Math.max(0,e.h-A-m),_=new Path2D;return _.roundRect(e.x+b,e.y+A,C,P,Math.min(d?y(d.trim().split(/\s+/)[0],Math.min(C,P)):0,C/2,P/2)),_}const xs=["Top","Right","Bottom","Left"],ko=(o,e)=>[2*o[0]-e[0],2*o[1]-e[1]],_a=o=>o.width<=0||o.height<=0||o.width<=1&&o.height<=1;let Go;function ws(o){if((Go==null?void 0:Go.of)===o)return Go.is;let e;try{e=Intl.getCanonicalLocales(o)[0]}catch{}return Go={of:o,is:e},e}function ts(o,e,l){const{origin:u,region:c,pinnedIn:d,skip:y,onStale:M,cacheKey:A=document.documentElement.className,found:E}=l,m=u.left,b=u.top,C=[],P=k=>!c||k.right>c.left&&k.left<c.right&&k.bottom>c.top&&k.top<c.bottom,_=ws(document.documentElement.lang),Z=document.createRange(),fe=(k,I,Se=!1,p=getComputedStyle(k),se)=>{if(y!=null&&y(k)||p.display==="none"||p.visibility==="hidden")return;const ie=I*Number(p.opacity);if(ie<.01)return;if(!Se&&k!==e&&(p.position==="fixed"||p.position==="sticky")){C.push({element:k,opacity:I}),E==null||E.pinned.push(k);return}const ve=()=>{const F=/flex|grid/.test(p.display),T=[];if(p.contentVisibility==="hidden")return;const Ne=k instanceof HTMLDetailsElement&&!k.open?k.querySelector(":scope > summary"):void 0;for(const H of k.childNodes){if(Ne!==void 0&&H!==Ne)continue;if(!(H instanceof Element)){T.push({node:H,childStyle:null,layer:1,z:0});continue}const Ee=getComputedStyle(H);let $;if(Ee.position!=="fixed"&&Ee.position!=="sticky"&&Ee.display!=="contents"&&($=H.getBoundingClientRect(),_a($)||!P($)))continue;const[G,We]=ps(Ee,F);T.push({node:H,childStyle:Ee,layer:G,z:We,rect:$})}T.sort((H,Ee)=>H.layer-Ee.layer||H.z-Ee.z);for(const{node:H,childStyle:Ee,rect:$}of T)Ee?fe(H,ie,!1,Ee,$):H.nodeType===Node.TEXT_NODE&&(o.globalAlpha=ie,us(o,H,p,m,b,_,P,Z))};if(p.display==="contents"){ve();return}const le=se??k.getBoundingClientRect();if(_a(le)||!P(le))return;if(E){if(Se)E.touched=!0;else if(!E.loose){const F=k.style;E.loose=p.animationName!=="none"||p.backgroundImage!=="none"&&p.backgroundAttachment.includes("fixed")||!!F&&!!(F.transform||F.translate||F.rotate||F.scale)}}const ye={x:le.left-m,y:le.top-b,w:le.width,h:le.height},_e=gs(p.clipPath,ye);_e&&(o.save(),o.clip(_e));try{const F=fs(p,ye);F?ms(o,ye,F,()=>ue(k,p,le,ye,ie,ve)):ue(k,p,le,ye,ie,ve)}finally{_e&&o.restore()}},ue=(k,I,Se,p,se,ie)=>{const ve=ns(I,Se.width,Se.height),le=/blur\(([\d.]+)px\)/.exec(I.backdropFilter);le&&ds(o,p,ve,Number(le[1])),o.globalAlpha=se;const ye=I.backgroundClip!=="text";if(ye&&qo(I.backgroundColor)&&(o.beginPath(),o.roundRect(p.x,p.y,p.w,p.h,ve),o.fillStyle=I.backgroundColor,o.fill()),ye&&I.backgroundImage!=="none"){const F={...p};c&&(F.x=Math.max(p.x,c.left-m),F.y=Math.max(p.y,c.top-b),F.w=Math.min(p.x+p.w,c.right-m)-F.x,F.h=Math.min(p.y+p.h,c.bottom-b)-F.y);const T=I.backgroundAttachment.includes("fixed")?{x:-m,y:-b,w:innerWidth,h:innerHeight}:p;o.save(),o.beginPath(),o.roundRect(p.x,p.y,p.w,p.h,ve),o.clip(),hs(o,I,T,F,M),o.restore()}if(I.borderWidth!=="0px"){const F=xs.map(me=>({width:parseFloat(I[`border${me}Width`])||0,line:I[`border${me}Style`],color:I[`border${me}Color`]})),[T,Ne,H,Ee]=F.map(me=>me.width),$=F.every(me=>me.width===T&&me.line===F[0].line&&me.color===F[0].color),G=[[p.x,p.y],[p.x+p.w,p.y],[p.x+p.w,p.y+p.h],[p.x,p.y+p.h]],We=[[p.x+Ee,p.y+T],[p.x+p.w-Ne,p.y+T],[p.x+p.w-Ne,p.y+p.h-H],[p.x+Ee,p.y+p.h-H]];F.forEach(({width:me,line:Gt,color:st},nt)=>{if(!(!(me>0)||Gt==="none"||!qo(st)||$&&nt>0)){if(o.save(),o.beginPath(),$)o.roundRect(p.x+me/2,p.y+me/2,p.w-me,p.h-me,rs(ve,me/2));else{const[ze,Et,rt,Tt]=[G[nt],G[(nt+1)%4],We[(nt+1)%4],We[nt]];Ja(ve)&&(o.roundRect(p.x,p.y,p.w,p.h,ve),o.clip(),o.beginPath());for(const[mt,pt]of[ko(ze,Tt),ko(Et,rt),ko(rt,Et),ko(Tt,ze)])o.lineTo(mt,pt);o.clip(),o.beginPath();const Oe=[(ze[0]+Tt[0])/2,(ze[1]+Tt[1])/2],kt=[(Et[0]+rt[0])/2,(Et[1]+rt[1])/2];o.moveTo(...ko(Oe,kt)),o.lineTo(...ko(kt,Oe))}o.lineWidth=me,o.strokeStyle=st,o.setLineDash(Gt==="dashed"?[4,3]:[]),o.stroke(),o.restore()}})}if(k instanceof SVGSVGElement){ls(o,k,I.color,p,M,A);return}if(k instanceof HTMLCanvasElement){k.width&&k.height&&Bo(k)&&o.drawImage(k,p.x,p.y,p.w,p.h);return}if(k instanceof HTMLImageElement){const F=k.currentSrc||k.src;if(!F)return;const T=k.complete&&k.naturalWidth&&Bo(k,F)?k:Qa(F);ga(T,M)&&Bo(T,F)&&Da(o,T,T.naturalWidth,T.naturalHeight,p,ve,I);return}if(k instanceof HTMLVideoElement){k.readyState>=2&&k.videoWidth&&Bo(k,k.currentSrc)&&Da(o,k,k.videoWidth,k.videoHeight,p,ve,I);return}const _e=k!==e&&I.overflow!=="visible"&&k!==document.body&&k!==document.documentElement;_e&&(o.save(),o.beginPath(),o.roundRect(p.x,p.y,p.w,p.h,ve),o.clip()),ie(),_e&&o.restore()};fe(e,1);for(let k=0;k<C.length;k++){if(d){const I=C[k].element.getBoundingClientRect();if(!(I.right>d.left&&I.left<d.right&&I.bottom>d.top&&I.top<d.bottom))continue}fe(C[k].element,C[k].opacity,!0)}o.globalAlpha=1}function bs(o,e,l,u,c){ts(o,e,{...c,origin:l,region:{left:l.left-u,top:l.top-u,right:l.left+l.width+u,bottom:l.top+l.height+u}})}function St(o,e,{omega:l,zeta:u},c){const d=o.x-e;if(u>.9995){const A=o.v+l*d,E=Math.exp(-l*c);o.x=e+(d+A*c)*E,o.v=(o.v-l*A*c)*E}else{const A=l*Math.sqrt(1-u*u),E=(o.v+u*l*d)/A,m=Math.exp(-u*l*c),b=Math.cos(A*c),C=Math.sin(A*c),P=(d*b+E*C)*m;o.x=e+P,o.v=m*A*(E*b-d*C)-u*l*P}const y=Math.max(1,Math.abs(e)),M=Math.abs(o.x-e)<5e-4*y&&Math.abs(o.v)<.005*y;return M&&(o.x=e,o.v=0),!M}const jo={amount:3.55,stack:3,select:.45,selectReach:1.6,selectSpread:1.2,selectLeave:.5,reach:1.65,spread:3,hold:.2,riseSpeed:60,fadeSpeed:5.5,spreadSpeed:5,cover:.9,coverUntil:.1,coverFadeSpeed:10,halo:.35},oe={line:1,band:.7,depth:.58,fall:1,soft:1,gain:1.8,dim:.65,under:.08,underFull:.24,reach:.55,reachMin:24,reachMax:96,near:.25,mid:.35,far:.4,bounce:.6,tint:1,fade:600},fa={...jo,reach:.7,spread:.7,riseSpeed:24,coverUntil:.5},vs={hold:.05,riseSpeed:90,fadeSpeed:11,spreadSpeed:10};({...jo});({...fa});const Ft={strength:.3,strengthDark:.16,press:1,size:.9,sizeMin:36,sizeMax:180,rise:.24,riseBounce:.2,fade:.42},Nt={press:{omega:16,zeta:.6},hoverX:{omega:17,zeta:.42},hoverY:{omega:12,zeta:.34},dropletOut:{omega:5,zeta:.72},dropletIn:{omega:13,zeta:.7},budBody:{omega:9,zeta:.6},budOut:{omega:10.8,zeta:.75},budIn:{omega:31.46,zeta:1},slide:{omega:14,zeta:.75},drag:{omega:40,zeta:.999}},Le={smallUntil:72,smallReach:4,smallReachPerPx:.15,reach:3,reachPerPx:.04,reachMax:10,resistance:.55,follow:.18,followPerPx:5e-4,release:.5,releaseBounce:.42,stretch:.5,stretchPerSpeed:7e-5,stretchPerDrift:5e-5,smallStretchMax:.2,stretchMax:.12,driftIn:12,driftOut:10},Qt={on:!0,reach:1.2,reachMin:2,reachMax:6,light:.07,lightFade:1};function os(o){return Math.min(Math.max(Qt.reach*o,Qt.reachMin),Math.max(Qt.reachMin,Qt.reachMax))}const Pt={wait:.117,lead:.05,stagger:.02,from:.5,seed:.35,grown:.55,grownStep:.05,overshoot:.06,softness:.26},ha=new WeakSet,ys=`[data-glass-tempo=quick]{--glass-swap-time:.25s;--glass-swap-ease:cubic-bezier(0.23,1,0.32,1);--glass-letter-time:.25s;--glass-letter-ease:cubic-bezier(0.23,1,0.32,1)}
[data-glass-tempo=default]{--glass-swap-time:.38s;--glass-swap-ease:cubic-bezier(.2,.8,.2,1);--glass-letter-time:.4s;--glass-letter-ease:ease-out}`;function Wa(o,e,l=.55){return e>0?Math.sign(o)*e*(1-1/(Math.abs(o)*l/e+1)):0}const Je=(o,e,l)=>o+(e-o)*l,X=(o,e=0,l=1)=>Math.max(e,Math.min(l,o)),zt=(o,e,l)=>{const u=X((l-o)/(e-o));return u*u*(3-2*u)},Ro=(o,e,l)=>[Je(o[0],e[0],l),Je(o[1],e[1],l),Je(o[2],e[2],l)],Ms=o=>`rgb(${Math.round(o[0]*255)} ${Math.round(o[1]*255)} ${Math.round(o[2]*255)})`,Ss=o=>!!o&&o!=="transparent"&&!/rgba\(.*,\s*0\)$/.test(o)&&!/\/\s*0\)$/.test(o);function Es(o){for(let e=o;e;e=e.parentElement){const l=getComputedStyle(e).backgroundColor;if(Ss(l))return l}return getComputedStyle(document.documentElement).colorScheme.includes("dark")?"black":"white"}const Yo=120,$a=["uDrops[0]","uDrops[1]","uDrops[2]","uDrops[3]"],Ts=`#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }
`,ks=`#version 300 es
precision highp float;
uniform sampler2D uWas, uNext;
uniform vec4 uMix;
out vec4 o;
void main() {
  vec2 st = gl_FragCoord.xy / vec2(textureSize(uNext, 0)) + uMix.xy;
  o = mix(textureLod(uWas, st, 0.0), texelFetch(uNext, ivec2(gl_FragCoord.xy), 0), uMix.z);
}
`,Rs=`#version 300 es
precision highp float;
uniform vec2 uSize, uCenter, uHalf, uLightDir;
uniform float uUnit, uDevicePx, uRadius, uBevel, uBodyX, uBand, uFieldRadius;
// The body's four corners, where they differ (GlassLens.corners): top left, top right, bottom
// right, bottom left. uCorners is their radius, uFieldCorners the radius the bend follows at each
// (as uRadius and uFieldRadius, which all four equal on every other glass).
uniform vec4 uCorners, uFieldCorners;
uniform vec3 uDrop;
// More droplets (GlassLens.droplets), four at most: centre, radius, bridge softness.
uniform vec4 uDrops[4];
uniform float uDropCount;
uniform vec4 uBlob;
uniform vec2 uBlobShape, uBlobNeck, uBlobFade;
uniform float uRim, uCaustic, uInner, uTopRefl, uTopBase, uRimWidth, uFresnel;
uniform float uShadow, uShadowSoft, uShadowOffset, uShadowFlush;
uniform float uLightMix, uEdgeClear;
uniform vec3 uSurface, uColor, uBorder;
uniform float uBorderWidth, uBorderAlpha;
// An outline (GlassLens.outline): its colour and opacity, and its width.
uniform vec4 uOutline;
uniform float uOutlineWidth;
uniform sampler2D uBack, uFront;
uniform float uTextured, uRefract, uMag, uDisp, uBlurCenter, uBlurEdge, uBlurShift, uFrost, uFrostBlur, uFrostMix;
uniform float uFrostEdge, uSaturation, uBendCurve, uEdgeBand;
uniform vec2 uRadial;
uniform vec4 uBezel;
uniform float uBezelShine;
uniform vec4 uGlow;
uniform vec2 uGlowHalo;
uniform float uGlowBlob;
uniform vec4 uLight;
uniform vec4 uBlobMat;
uniform vec4 uBlobLine;
uniform vec4 uBlobLook;
// The frost of large glass, worked out beforehand at a fraction of the size (FROST_PASS in the
// engine). uFrostPass.x: 0 = no such picture, the frost is worked out here as ever; 1 = this draw
// is that picture; 2 = this draw reads it. Then how many pixels one of its texels covers each
// way, and 1 / (that x the picture's size), to find a pixel in it.
uniform sampler2D uFrostPic;
uniform vec4 uFrostPass;
// How many halvings smaller the picture of the page was painted (BACK_SKIP in the engine): its
// mip levels are read that many lower.
uniform float uBackSkip;
uniform float uCssPx;
uniform sampler2D uAround;
uniform vec4 uAroundBox;
uniform float uAroundScale, uReach;
uniform vec4 uMirror, uSeen;
uniform vec2 uBounce;
uniform float uFall, uSoft;
uniform vec2 uUnder;
// The glass this one melts into (COHESION), up to four, in this glass's design units. uNear: centre
// (from the lens centre) and half size. uNearShape: corner radius, the radius its bend follows (as
// uFieldRadius), the bridge's softness, bevel. What the two share across the bridge: uNearTint
// (tint colour and how much of it covers clear glass, or the colour of tinted glass), uNearLine
// (rim line colour and opacity), uNearLook (bend, 1 = clear, rim line width, cursor light angle),
// uNearShade (shadow, its softness and offset, its design unit in this glass's), uNearMirror (as
// uMirror.z, uReach and uSoft, and how much it mirrors, × this glass's) and the light of a press,
// uNearGlow and uNearLight (as uGlow and uLight).
// uNearPair: 1 = that glass's canvas lies over this one's; how joined the two are (0 = apart, 1 =
// the bridge between them has some body: the light of a press on either fills both).
uniform float uNearCount;
uniform vec4 uNear[4], uNearShape[4], uNearTint[4], uNearLine[4], uNearLook[4], uNearShade[4], uNearMirror[4], uNearGlow[4], uNearLight[4];
uniform vec2 uNearPair[4];
// How far the light of a press runs into the glass it reaches before it has faded (× its half height).
uniform float uNearFade;
out vec4 outColor;

// design units -> texture uv (textures are uploaded flipped: top row at v = 1)
vec2 toUv(vec2 d) {
  vec2 q = d * uUnit;
  return clamp(vec2(q.x / uSize.x, 1.0 - q.y / uSize.y), vec2(0.0005), vec2(0.9995));
}
vec3 backdrop(vec2 st, float lod) {
  vec4 c = textureLod(uBack, st, max(lod - uBackSkip, 0.0));
  return c.rgb + (1.0 - c.a) * uSurface;
}
// What surrounds the glass (GlassLens.reflection), at a point of the canvas in design units and
// blurred over spread. Where the picture is empty, or there is none, it is the surface colour.
vec3 around(vec2 d, float spread) {
  vec2 st = clamp((d - uAroundBox.xy) / uAroundBox.zw, vec2(0.002), vec2(0.998));
  vec4 c = textureLod(uAround, vec2(st.x, 1.0 - st.y), log2(max(spread * uAroundScale, 1.0)));
  return c.rgb + (1.0 - c.a) * uSurface;
}
// Frosted glass: the backdrop under a gaussian blur of deviation sigma (design units),
// gathered from 32 taps on a golden-angle spiral out to 2.5 deviations. Each tap reads a
// mip about as wide as the gap between taps, so the frost stays smooth while the backdrop moves.
vec3 frosted(vec2 p, float sigma) {
  float lod = max(log2(sigma * 0.8 * uUnit) - 0.5, 0.0);
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int i = 0; i < 32; i++) {
    float f = float(i) + 0.5;
    float r = sqrt(f / 32.0) * 2.5 * sigma;
    float a = f * 2.39996323;
    float w = exp(-0.5 * r * r / (sigma * sigma));
    sum += backdrop(toUv(p + r * vec2(cos(a), sin(a))), lod) * w;
    total += w;
  }
  return sum / total;
}
// The sharp bend: the backdrop at p pushed by bend, its colours split slightly.
vec3 bent(vec2 p, vec2 bend, float split, float lod) {
  return vec3(
    backdrop(toUv(p + bend * (1.0 + split)), lod).r,
    backdrop(toUv(p + bend), lod).g,
    backdrop(toUv(p + bend * (1.0 - split)), lod).b);
}
float roundRect(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
// The body: a rounded box with a radius of its own in each corner. (The four distances agree
// where the quadrants meet: away from a corner, a rounded box does not depend on its radius.)
float bodyRect(vec2 p, vec4 r) {
  return roundRect(p, uHalf, p.x < 0.0 ? (p.y < 0.0 ? r.x : r.w) : (p.y < 0.0 ? r.y : r.z));
}
float melt(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (a - b) / k, 0.0, 1.0);
  return mix(a, b, h) - k * h * (1.0 - h);
}
// The glass shape: a pill body, smoothly unioned with a separating droplet.
float bodyShape(vec2 p) {
  float body = bodyRect(p - vec2(uBodyX, 0.0), uCorners);
  if (uDrop.y > 0.0) {
    float d = length(p - vec2(uDrop.x, 0.0)) - uDrop.y;
    float k = max(uDrop.z, 1e-3);
    float h = clamp(0.5 + 0.5 * (d - body) / k, 0.0, 1.0);
    body = mix(d, body, h) - k * h * (1.0 - h);
  }
  // A row of droplets: each melts into the body and the droplets before it, so they leave as a chain.
  for (int i = 0; i < 4; i++) {
    if (float(i) >= uDropCount) break;
    body = melt(length(p - uDrops[i].xy) - uDrops[i].z, body, max(uDrops[i].w, 1e-3));
  }
  return body;
}
// ...and with the optional second box (uBlobShape.y = its bridge softness, 0 = none).
float blobSoft(vec2 p) {
  float k = uBlobShape.y;
  if (uBlobNeck.y > 0.0) {
    float n = (p.x - uBlobNeck.x) / uBlobNeck.y;
    // A peaked falloff: as the softness drops, the bridge thins into a thread before it breaks.
    k *= exp(0.2 - sqrt(n * n + 0.04));
  }
  // On a small body the bridge belongs to the side that faces the second box: towards the far
  // edge the softness fades out (uBlobFade: how much, and how far in), or it raises a ridge there.
  if (uBlobFade.x > 0.0) {
    float back = smoothstep(-uHalf.y, -uHalf.y + 2.0 * uHalf.y * max(uBlobFade.y, 0.01), p.y * sign(uBlob.y));
    k *= mix(1.0, back, uBlobFade.x);
  }
  return max(k, 1e-3);
}
// The glass's own shape: the body, its droplet and its blob.
float selfShape(vec2 p) {
  float s = bodyShape(p);
  if (uBlobShape.y <= 0.0) return s;
  return melt(roundRect(p - uBlob.xy, uBlob.zw, uBlobShape.x), s, blobSoft(p));
}
// A glass this one melts into (COHESION): a rounded box.
float nearBox(int i, vec2 p) {
  return roundRect(p - uNear[i].xy, uNear[i].zw, uNearShape[i].x);
}
// The shape: its own, melted into every glass within reach.
float shape(vec2 p) {
  float s = selfShape(p);
  for (int i = 0; i < 4; i++) {
    if (float(i) >= uNearCount) break;
    s = melt(nearBox(i, p), s, max(uNearShape[i].z, 1e-3));
  }
  return s;
}
// What casts the drop shadow: the body alone once a blob has a glass of its own.
float caster(vec2 p) {
  return uBlobShape.y > 0.0 && uBlobLine.z > 0.5 ? bodyShape(p) : shape(p);
}
// The body with corners at least as round as the bend is deep (see uBand in main).
float field(vec2 p) {
  float f = bodyRect(p - vec2(uBodyX, 0.0), uFieldCorners);
  if (uBlobShape.y > 0.0) f = melt(roundRect(p - uBlob.xy, uBlob.zw, uBlobShape.x), f, blobSoft(p));
  for (int i = 0; i < 4; i++) {
    if (float(i) >= uNearCount) break;
    f = melt(roundRect(p - uNear[i].xy, uNear[i].zw, uNearShape[i].y), f, max(uNearShape[i].z, 1e-3));
  }
  return f;
}
// The reference darkens linear colour; on sRGB values the same factor is k^(1/2.2).
float dim(float k) { return pow(clamp(k, 0.0, 1.0), 1.0 / 2.2); }
vec3 dim(vec3 k) { return pow(clamp(k, 0.0, 1.0), vec3(1.0 / 2.2)); }
float height(vec2 p, float bevel) {
  float t = pow(clamp(-shape(p) / bevel, 0.0, 1.0), 1.0 / 1.4);
  return sqrt(1.0 - (1.0 - t) * (1.0 - t));
}
// Radial bend (the SVG card's): towards the centre, strongest at the rim, fading over the
// half size. uRadial is the full bend per axis (design units); uEdgeBand / 0.35 = bendDepth.
float radialRatio(float d) {
  return clamp(1.0 - abs(d) / (min(uHalf.x, uHalf.y) * uEdgeBand / 0.35), 0.0, 1.0);
}
// d = shape(q): the caller has it already.
vec2 radialBend(vec2 q, float d) {
  vec2 c = q - vec2(uBodyX, 0.0);
  float k = pow(radialRatio(d), uBendCurve) * smoothstep(1.5 * uCssPx, -0.5 * uCssPx, d);
  return -c / max(length(c), 1e-4) * k * uRadial;
}
// Frost after the bend: every tap is bent on its own, and taps outside the glass are left
// out (the SVG filter saw nothing beyond the card), so the rim keeps its colour.
vec3 frostedRadial(vec2 q, float dq, float sigma) {
  float lod = max(log2(sigma * 0.8 * uUnit) - 0.5, 0.0);
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int i = 0; i < 32; i++) {
    float f = float(i) + 0.5;
    float r = sqrt(f / 32.0) * 2.5 * sigma;
    float a = f * 2.39996323;
    vec2 t = q + r * vec2(cos(a), sin(a));
    // One shape per tap: it masks the tap and bends it.
    float dt = shape(t);
    float w = exp(-0.5 * r * r / (sigma * sigma)) * step(dt, 0.0);
    sum += backdrop(toUv(uCenter + t + radialBend(t, dt)), lod) * w;
    total += w;
  }
  return total > 1e-4 ? sum / total : backdrop(toUv(uCenter + q + radialBend(q, dq)), lod);
}
// How much of the frost this deep in the glass is read from the picture (0 = worked out here).
// Within four of the picture's texels of the rim it is worked out in full: it changes too fast
// there for a smaller picture. The picture fades in over the inner half of that band.
float frostDeep(float d) {
  if (uFrostPass.x < 1.5) return 0.0;
  float band = 4.0 * uFrostPass.y * uDevicePx;
  return 1.0 - smoothstep(-band, -0.5 * band, d);
}
vec3 frostPicture() {
  return texture(uFrostPic, gl_FragCoord.xy * uFrostPass.zw).rgb;
}

void main() {
  // The frost's own pass draws one texel for every uFrostPass.y pixels each way, and a little
  // past the rim, so that a pixel on the rim finds its neighbours in the picture.
  bool pre = uFrostPass.x > 0.5 && uFrostPass.x < 1.5;
  vec2 fc = pre ? gl_FragCoord.xy * uFrostPass.y : gl_FragCoord.xy;
  float frostReach = pre ? 1.0 + 2.0 * uFrostPass.y * uDevicePx : 1.0;
  vec2 px = vec2(fc.x, uSize.y - fc.y);
  vec2 local = px / uUnit - uCenter;
  float dist = shape(local);

  // Melted into other glass (COHESION), both canvases draw one body: each its own side of the line
  // where the two glasses are as near (side: how much nearer the nearest neighbour is here). What
  // the look depends on is shared across the bridge: a neighbour takes r / (1 + Σ r) of it, none
  // deep in this glass, half on that line, all of it deep in its own glass. Both canvases work out
  // the same values on the line, so it does not show. Without neighbours, each is this glass's own.
  float side = -1.0;
  float share = 1.0;
  float mine = dist;
  float nearTotal = 1.0;
  float nearT[4] = float[4](0.0, 0.0, 0.0, 0.0);
  float nearD[4] = float[4](0.0, 0.0, 0.0, 0.0);
  float scale = 1.0;
  float bevel = uBevel;
  float refract = uRefract;
  float blurShift = uBlurShift;
  float shadowAmount = uShadow;
  float shadowSoft = uShadowSoft;
  float shadowOffset = uShadowOffset;
  float ny = local.y / uHalf.y;
  float nx = (local.x - uBodyX) / uHalf.x;
  float ly = local.y;
  vec2 lightDir = uLightDir;
  vec3 lineColor = uBorder;
  float lineAlpha = step(1e-4, uBorderWidth) * uBorderAlpha;
  float lineWidth = uBorderWidth;
  vec3 mirrorShape = vec3(uMirror.z, uReach, uSoft);
  float glowNear = 0.0;
  float lightNear = 0.0;
  float ownLight = 1.0;
  if (uNearCount > 0.0) {
    mine = selfShape(local);
    float nearest = 1e9;
    float sumScale = 1.0;
    float sumBevel = uBevel;
    float sumRefract = uRefract;
    vec3 sumShadow = vec3(uShadow, uShadowSoft, uShadowOffset);
    vec3 sumPlace = vec3(ny, nx, ly);
    vec2 sumDir = uLightDir;
    vec3 sumLine = uBorder * lineAlpha;
    float sumAlpha = lineAlpha;
    float sumWidth = uBorderWidth * lineAlpha;
    vec3 sumMirror = mirrorShape;
    float apartAll = 0.0;
    float glowJoined = 0.0;
    float lightJoined = 0.0;
    for (int i = 0; i < 4; i++) {
      if (float(i) >= uNearCount) break;
      float d = nearBox(i, local);
      nearD[i] = d;
      nearest = min(nearest, d);
      // How far this point has gone over to the neighbour: 0 to 1 across the bridge's softness.
      float t = clamp(0.5 + (mine - d) / max(uNearShape[i].z, 1e-3), 0.0, 1.0);
      nearT[i] = t;
      float r = t / max(1.0 - t, 1e-4);
      nearTotal += r;
      vec4 n = uNear[i];
      sumScale += r * uNearShade[i].w;
      sumBevel += r * uNearShape[i].w;
      sumRefract += r * uNearLook[i].x;
      sumShadow += r * uNearShade[i].xyz;
      sumPlace += r * vec3((local.y - n.y) / n.w, (local.x - n.x) / n.z, local.y - n.y);
      sumDir += r * vec2(cos(uNearLook[i].w), sin(uNearLook[i].w));
      float a = uNearLine[i].w;
      sumLine += r * a * uNearLine[i].rgb;
      sumAlpha += r * a;
      sumWidth += r * a * uNearLook[i].z;
      sumMirror += r * uNearMirror[i].xyz;
      // The light of a press on either glass: shared like the rest while they are apart, and all of
      // it everywhere once they are joined, so it runs on through the whole body.
      // ...fading as it goes deeper into this glass from the line between them, as a reflection would.
      float join = uNearPair[i].y * exp(-max(d - mine, 0.0) / max(uHalf.y * uNearFade, 0.5));
      float apart = r * (1.0 - join);
      apartAll += apart;
      vec2 gd = (local - uNearGlow[i].xy) / max(uNearGlow[i].z, 1.0);
      float glow = uNearGlow[i].w * exp(-dot(gd, gd));
      float light = uNearLight[i].w * max(1.0 - length(local - uNearLight[i].xy) / max(uNearLight[i].z, 1e-3), 0.0);
      glowNear += apart * glow;
      lightNear += apart * light;
      glowJoined += join * glow;
      lightJoined += join * light;
    }
    side = mine - nearest;
    share = clamp(0.5 - side / (4.0 * uDevicePx), 0.0, 1.0);
    // Lengths built into the look (in design units) follow the shared design unit.
    scale = sumScale / nearTotal;
    bevel = sumBevel / nearTotal;
    refract = sumRefract / nearTotal;
    blurShift = uBlurShift + log2(max(scale, 1e-3));
    shadowAmount = sumShadow.x / nearTotal;
    shadowSoft = sumShadow.y / nearTotal;
    shadowOffset = sumShadow.z / nearTotal;
    ny = sumPlace.x / nearTotal;
    nx = sumPlace.y / nearTotal;
    ly = sumPlace.z / nearTotal;
    if (dot(sumDir, sumDir) > 1e-6) lightDir = normalize(sumDir);
    lineAlpha = sumAlpha / nearTotal;
    if (sumAlpha > 1e-4) {
      lineColor = sumLine / sumAlpha;
      lineWidth = sumWidth / sumAlpha;
    }
    mirrorShape = sumMirror / nearTotal;
    glowNear = glowNear / nearTotal + glowJoined;
    lightNear = lightNear / nearTotal + lightJoined;
    ownLight = 1.0 - apartAll / nearTotal;
  }

  // Drop shadow: tight + ambient, kept near the glass, faded before the canvas edge.
  float vFade = smoothstep(-0.1, 0.9, ny) * 0.92 + 0.08;
  // (uShadowFlush: the shadow is whole from the edge on, with no lighter band between it and the glass.)
  float outside = mix(smoothstep(-4.0 * scale, 14.0 * scale, dist), 1.0, uShadowFlush);
  float near = 1.0 - smoothstep(-6.0 * scale, shadowSoft, caster(local - vec2(0.0, shadowOffset)));
  float far = 1.0 - smoothstep(-10.0 * scale, shadowSoft * 1.5, caster(local - vec2(0.0, shadowOffset * 1.6)));
  float border = min(min(px.x, px.y), min(uSize.x - px.x, uSize.y - px.y));
  float sh = clamp((near + far) * shadowAmount * vFade * outside, 0.0, 0.85) * smoothstep(0.0, 14.0, border);
  // One glass over the other, the upper one's shadow falls across the line between the two, onto
  // the lower one's side, and the shared place (ny) there says "above my middle: no shadow": the
  // shadow would stop at the line. So stacked glasses each cast their own shadow whole, on both
  // sides of the line, as two that have not melted do (see share below). stacked: 0 for glasses
  // side by side, where nothing of this is done, to 1 for one right over the other.
  float stacked = 0.0;
  if (uNearCount > 0.0) {
    for (int i = 0; i < 4; i++) {
      if (float(i) >= uNearCount) break;
      vec4 n = uNear[i];
      float gapX = abs(n.x - uBodyX) - uHalf.x - n.z;
      float gapY = abs(n.y) - uHalf.y - n.w;
      stacked = max(stacked, smoothstep(0.0, 1.0, (gapY - gapX) / max(min(uHalf.y, n.w), 1e-3)));
    }
    if (stacked > 0.0) {
      bool alone = uBlobShape.y > 0.0 && uBlobLine.z > 0.5;
      vec2 nearAt = local - vec2(0.0, uShadowOffset);
      vec2 farAt = local - vec2(0.0, uShadowOffset * 1.6);
      float ownNear = 1.0 - smoothstep(-6.0, uShadowSoft, alone ? bodyShape(nearAt) : selfShape(nearAt));
      float ownFar = 1.0 - smoothstep(-10.0, uShadowSoft * 1.5, alone ? bodyShape(farAt) : selfShape(farAt));
      float ownFade = smoothstep(-0.1, 0.9, local.y / uHalf.y) * 0.92 + 0.08;
      float ownOutside = mix(smoothstep(-4.0, 14.0, mine), 1.0, uShadowFlush);
      float own = clamp((ownNear + ownFar) * uShadow * ownFade * ownOutside, 0.0, 0.85) * smoothstep(0.0, 14.0, border);
      sh = mix(sh, own, stacked);
    }
  }
  vec4 outsideCol = vec4(0.0, 0.0, 0.0, 1.0 - dim(1.0 - sh));

  // Glow (see below): its strength here. It stays inside the glass unless a halo is asked for
  // (uGlowHalo: 1 = around the body, 2 = around the blob; and how much).
  float glowAt = 0.0;
  if (uGlow.w > 0.0) {
    vec2 gd = (local - uGlow.xy) / max(uGlow.z, 1.0);
    glowAt = uGlow.w * exp(-dot(gd, gd));
    if (uGlowHalo.x > 0.5) {
      // Past that edge it brightens the page the same way: the page's own colour at its
      // brightest, laid over just thick enough to lift the surface colour to L^(1 / (1 + halo)).
      float edgeDist = uGlowHalo.x > 1.5 ? roundRect(local - uBlob.xy, uBlob.zw, uBlobShape.x) : bodyRect(local - vec2(uBodyX, 0.0), uCorners);
      float halo = glowAt * uGlowHalo.y * exp(-max(edgeDist, 0.0) / 28.0) * smoothstep(0.0, 14.0, border);
      float pageL = max(dot(uSurface, vec3(0.2126, 0.7152, 0.0722)), 1e-4);
      float pageMax = max(max(uSurface.r, uSurface.g), uSurface.b);
      float cover = clamp((pow(pageL, 1.0 / (1.0 + halo)) / pageL - 1.0) * pageMax / max(1.0 - pageMax, 1e-3), 0.0, 1.0);
      outsideCol = vec4(uSurface / max(pageMax, 1e-3) * cover, cover + outsideCol.a * (1.0 - cover));
    }
  }

  // Outside the glass the shadow (and the halo) is the whole pixel: about half of every canvas
  // stops here, before the bevel, the bend and the light are worked out.
  float aa = max(fwidth(dist), 1e-4);
  float mask = 1.0 - smoothstep(-aa, aa, dist);
  // Past the line, the neighbour's own canvas draws the body: here only this glass's share of the
  // shadow the two cast together. Along the line the two canvases cross-fade over a few px: the
  // one beneath draws its glass a little past the line, and the one above fades in over it, so
  // what little the two pictures differ by (each blurs its own picture of the page) does not show
  // as a line. cover: how much of the glass this canvas draws here.
  float cover = 1.0;
  if (uNearCount > 0.0) {
    // (Stacked, each casts its own shadow on both sides: see stacked above.)
    outsideCol *= stacked > 0.0 ? mix(share, 1.0, stacked) : share;
    float fade = 4.0 * uCssPx;
    for (int i = 0; i < 4; i++) {
      if (float(i) >= uNearCount) break;
      float s = mine - nearD[i];
      if (uNearPair[i].x > 0.5) cover *= step(s, fade + 2.0 * uDevicePx);
      else cover *= smoothstep(fade, -fade, s);
    }
    if (cover <= 0.0 && !pre) {
      outColor = outsideCol * (1.0 - mask);
      return;
    }
  }
  if (mask <= 0.0 && !pre) {
    outColor = outsideCol;
    return;
  }

  // The lighting belongs to the body. A melted blob takes none of it (no reflection, inner
  // shading, rim light or caustic): its face stays flat, and the light fades out where it begins.
  float lit = 1.0;
  if (uBlobShape.y > 0.0) lit = 1.0 - smoothstep(-2.0, 8.0, bodyRect(local - vec2(uBodyX, 0.0), uCorners));
  // A blob with a glass of its own: its tint, frost and bend take over where the light leaves.
  float own = (1.0 - lit) * uBlobLine.z;
  float frostCover = mix(uFrost, uBlobMat.x, own);
  float frostBlur = mix(uFrostBlur, uBlobMat.y, own);
  float bendCurve = mix(uBendCurve, uBlobMat.z, own);
  float edgeBand = mix(uEdgeBand, uBlobMat.w, own);

  // Surface normal from the bevel height field.
  float e = 1.25 * scale;
  float h = height(local, bevel);
  vec2 grad = vec2(height(local + vec2(e, 0.0), bevel) - h, height(local + vec2(0.0, e), bevel) - h) / e;
  vec3 normal = normalize(vec3(-grad * 42.0 * scale, 1.0));
  float depth = clamp(1.0 - h, 0.0, 1.0);
  float edge = 1.0 - smoothstep(0.0, bevel * edgeBand, -dist);
  vec2 dir = normalize(vec2(shape(local + vec2(e, 0.0)) - dist, shape(local + vec2(0.0, e)) - dist) + 1e-6);

  vec3 glass;
  if (uTextured > 0.5 && uBezel.x > 0.0) {
    // Bezel bend (Glisse's optics, MIT). uBezel: the bevel's width, the pull at the very edge
    // (design units), the zoom, and how far apart the colours are read along the pull.
    // The way in from the rim turns smoothly round each corner: that of a shape whose corners
    // are at least as round as the bevel is wide (the field; see uFieldRadius).
    float fd = field(local);
    vec2 way = normalize(vec2(field(local + vec2(e, 0.0)) - fd, field(local + vec2(0.0, e)) - fd) + 1e-6);
    float x = clamp(-dist / uBezel.x, 0.0, 1.0);
    float pull = uBezel.y * (1.0 - sqrt((2.0 - x) * x));
    vec2 middle = uCenter + vec2(uBodyX, 0.0);
    vec2 base = middle + (local - vec2(uBodyX, 0.0)) / uBezel.z - way * pull;
    vec2 spread = way * pull * uBezel.w;
    // (Read apart by under a fifth of a device px, the colours are one reading.)
    bool split = dot(spread, spread) * uUnit * uUnit >= 0.04;
    if (frostBlur > 0.0 && dist < frostReach) {
      // Frosted: each colour gathers its own patch, where the weight of its readings lies.
      // (Deep in large glass it is read from the frost's own picture, as on every other bend.)
      float deep = frostDeep(dist);
      vec3 frost = deep > 0.0 ? frostPicture() : vec3(0.0);
      if (deep < 1.0) {
        vec3 here = split
          ? vec3(frosted(base + spread * 0.7778, frostBlur).r, frosted(base, frostBlur).g, frosted(base - spread * 0.7778, frostBlur).b)
          : frosted(base, frostBlur);
        frost = mix(here, frost, deep);
      }
      if (pre) {
        outColor = vec4(frost, 1.0);
        return;
      }
      glass = frost;
    } else if (split) {
      // Seven readings along the bend: red weighted to the far end, blue to the near, green
      // between, each as soft as the readings are apart, so the colours run into each other.
      float wide = max(log2(max(length(spread) * uUnit / 3.0, 1.0)), 0.0);
      vec3 a = backdrop(toUv(base + spread), wide);
      vec3 b = backdrop(toUv(base + spread * 0.6667), wide);
      vec3 c = backdrop(toUv(base + spread * 0.3333), wide);
      vec3 d = backdrop(toUv(base), wide);
      vec3 f = backdrop(toUv(base - spread * 0.3333), wide);
      vec3 g = backdrop(toUv(base - spread * 0.6667), wide);
      vec3 k = backdrop(toUv(base - spread), wide);
      glass = vec3(
        (a.r + b.r * 0.6667 + c.r * 0.3333) * 0.5,
        (b.g * 0.3333 + c.g * 0.6667 + d.g + f.g * 0.6667 + g.g * 0.3333) / 3.0,
        (f.b * 0.3333 + g.b * 0.6667 + k.b) * 0.5);
    } else {
      glass = backdrop(toUv(base), 0.0);
    }
    if (uSaturation != 1.0) glass = max(mix(vec3(dot(glass, vec3(0.2126, 0.7152, 0.0722))), glass, uSaturation), 0.0);
  } else if (uTextured > 0.5 && (uRadial.x > 0.0 || uRadial.y > 0.0)) {
    // Radial bend, then frost: the old SVG card's rim.
    float ratio = radialRatio(dist);
    float sharpLod = max(uBlurShift, 0.0);
    if (uFrostBlur > 0.0 && dist < frostReach) {
      float deep = frostDeep(dist);
      vec3 frost = deep > 0.0 ? frostPicture() : vec3(0.0);
      if (deep < 1.0) frost = mix(frostedRadial(local, dist, uFrostBlur * mix(1.0, uFrostEdge, pow(ratio, 1.3))), frost, deep);
      if (pre) {
        outColor = vec4(frost, 1.0);
        return;
      }
      glass = uFrostMix < 1.0 ? mix(bent(uCenter + local, radialBend(local, dist), uDisp * 0.35, sharpLod), frost, uFrostMix) : frost;
    } else {
      glass = bent(uCenter + local, radialBend(local, dist), uDisp * 0.35, sharpLod);
    }
    if (uSaturation != 1.0) glass = max(mix(vec3(dot(glass, vec3(0.2126, 0.7152, 0.0722))), glass, uSaturation), 0.0);
  } else if (uTextured > 0.5) {
    // Refraction: magnify the middle, bend inwards at the rim, split colours slightly.
    // A lens with square corners (uBand > 0) bends deeper than its corner radius. The
    // bend then follows a shape whose corners are at least that round: on the real
    // shape its direction would break along the diagonals. Mask and light keep the real shape.
    float bendEdge = edge;
    vec2 bendDir = dir;
    if (uBand > 0.0) {
      float fd = field(local);
      bendDir = normalize(vec2(field(local + vec2(e, 0.0)) - fd, field(local + vec2(0.0, e)) - fd) + 1e-6);
      bendEdge = 1.0 - smoothstep(0.0, uBand, -fd);
    }
    vec2 magnified = local / (uMag * h + 1.0);
    vec2 bend = -bendDir * refract * pow(bendEdge, bendCurve);
    float split = uDisp * 0.35 * (1.0 - own);
    float lod = max(mix(uBlurCenter, uBlurEdge, pow(bendEdge, 1.3)) + blurShift, 0.0);
    vec2 at = uCenter + magnified;
    if (frostBlur > 0.0 && dist < frostReach) {
      // Frosted (inside the glass only: outside, nothing of it shows). The frost hides the
      // colour split, so one bent point is enough; uFrostMix lets the sharp bend show through.
      float deep = frostDeep(dist);
      vec3 frost = deep > 0.0 ? frostPicture() : vec3(0.0);
      if (deep < 1.0) frost = mix(frosted(at + bend, frostBlur * mix(1.0, uFrostEdge, pow(bendEdge, 1.3))), frost, deep);
      if (pre) {
        outColor = vec4(frost, 1.0);
        return;
      }
      glass = uFrostMix < 1.0 ? mix(bent(at, bend, split, lod), frost, uFrostMix) : frost;
    } else {
      glass = bent(at, bend, split, lod);
    }
    // Vibrancy: what shows through, more (or less) saturated; a blob's own glass has its own.
    float vivid = mix(uSaturation, uBlobLook.w, own);
    if (vivid != 1.0) glass = max(mix(vec3(dot(glass, vec3(0.2126, 0.7152, 0.0722))), glass, vivid), 0.0);
  } else {
    // Tinted glass: its own colour in the middle, thinning towards the rim.
    glass = mix(uSurface, uColor, 1.0 - edge * uEdgeClear);
  }

  // (The frost's own pass ends here: where there is no frost, its picture is empty.)
  if (pre) {
    outColor = vec4(0.0);
    return;
  }

  // Top reflection.
  float top = ((1.0 - smoothstep(-0.05, 0.75, ny)) * (1.0 - nx * 0.12) * uTopRefl * 0.6 + uTopBase) * lit;
  vec3 topDim = dim(1.0 - vec3(1.0, 1.0, 0.72) * top);
  glass *= topDim;
  vec3 seenThrough = glass;

  // Frosted resting state: a still lens is the flat highlight colour.
  glass = mix(glass, mix(uColor, uBlobLook.rgb, own), frostCover * step(0.5, uTextured));
  // Melted into a neighbour (COHESION), the glass turns into that one's tint or colour across the
  // bridge. Clear glass beside tinted turns all the way by the line, for the tinted side cannot
  // draw what lies behind: that one keeps its own look, and the clear side meets it there.
  float mirrorShare = 1.0;
  if (uNearCount > 0.0) {
    vec3 sumLook = glass;
    float sumW = 1.0;
    float sumMirrors = 1.0;
    for (int i = 0; i < 4; i++) {
      if (float(i) >= uNearCount) break;
      bool clearNear = uNearLook[i].y > 0.5;
      float t = clearNear == (uTextured > 0.5) ? nearT[i] : (clearNear ? 0.0 : min(1.0, 2.0 * nearT[i]));
      float w = t / max(1.0 - t, 1e-4);
      vec3 look = clearNear ? mix(seenThrough, uNearTint[i].rgb, uNearTint[i].a) : mix(uSurface, uNearTint[i].rgb, 1.0 - edge * uEdgeClear) * topDim;
      sumLook += w * look;
      sumW += w;
      sumMirrors += w * uNearMirror[i].w;
    }
    glass = sumLook / sumW;
    // What it mirrors is shared the same way: towards tinted glass, which mirrors nothing, it fades
    // out. Each canvas mirrors its own picture of the surroundings, so the mirror fades out across
    // the bridge too, to nothing on the line: the middle of one body mirrors nothing anyway.
    mirrorShare = sumMirrors / sumW;
    for (int i = 0; i < 4; i++) {
      if (float(i) >= uNearCount) break;
      mirrorShare *= 1.0 - 4.0 * nearT[i] * (1.0 - nearT[i]);
    }
  }

  // Inner shading: just inside the rim, a wide band on the left, a deep ring.
  float up = clamp(-dir.y, 0.0, 1.0);
  float right = clamp(dir.x, 0.0, 1.0);
  float left = clamp(-dir.x, 0.0, 1.0);
  float down = clamp(dir.y, 0.0, 1.0);
  float inner = uInner * lit;
  float innerBand = smoothstep(bevel * -0.19, bevel * -0.024, dist);
  glass *= dim(1.0 - innerBand * (up + left * 0.6 + right * 0.3 + down * 0.15) * inner * 2.2);
  float deepBand = smoothstep(bevel * -0.73, bevel * -0.13, dist);
  glass *= dim(1.0 - deepBand * left * inner * 2.0);
  float hx = (dist + bevel * 0.45) / (bevel * 0.26);
  float ring = exp(-hx * hx);
  glass *= dim(1.0 - ring * (right * 0.9 + up * 0.5 + left * 0.4 + down * 0.3) * inner * 1.5);

  // Rim light + fresnel; leans a little towards the cursor when there is one.
  float fresnel = pow(clamp(1.0 - normal.z, 0.0, 1.0), 6.0);
  float rimW = max(uDevicePx * 1.1, scale) * uRimWidth;
  float rimLine = 1.0 - smoothstep(0.0, rimW * 1.6, abs(dist + rimW * 1.8));
  float fall = exp(-(ly / (30.0 * scale)) * (ly / (30.0 * scale)));
  float studio = right * right * fall * 0.9 + down * down * 0.2 + left * left * 0.55;
  float lightCos = dot(dir, lightDir);
  float facing = clamp(lightCos, 0.0, 1.0);
  float away = clamp(-lightCos, 0.0, 1.0);
  float aimed = facing * facing * 0.9 + away * away * 0.55;
  float lean = uLightMix * 0.4;
  float rimDir = mix(studio, aimed, lean);
  float front = mix(right, facing, lean);
  float back = mix(left, away, lean);
  // What this point of the glass mirrors. The bevel is a curved mirror: its very edge looks far
  // out, the way the rim faces there, and the look shortens with depth, down to nothing at the
  // band's inner end (uMirror.z). So a neighbour's picture is squeezed into the rim, deepest
  // where it is nearest and thinner as the rim turns away from it: a crescent on a round glass,
  // on a pill a band that tapers round the ends. Each point gathers a soft patch of the
  // surroundings (uSoft wide) at three places along its look, so the picture has no hard edge.
  // What the glass lies on is gathered the same way on the rim's inner side, as far in as the
  // look goes out (no further than the glass's shorter half): the mirror shows what differs from
  // that, so a picture the glass lies on is not taken for a neighbour. It counts once it differs
  // from the page's surface by more than a neighbour's colour can reach in through those soft
  // patches (uUnder: from where, and where in full): on a plain page it is the surface itself.
  float into = clamp(-dist / mirrorShape.x, 0.0, 1.0);
  float look = mirrorShape.y * (1.0 - into);
  vec2 rimAt = uCenter + local - dir * dist;
  vec2 across = vec2(-dir.y, dir.x) * mirrorShape.z * 0.7;
  bool mirrors = uMirror.x + uMirror.y > 0.0 && into < 1.0;
  float inside = min(uHalf.x, uHalf.y);
  vec3 seen = vec3(0.0);
  vec3 under = mirrors ? vec3(0.0) : uSurface;
  for (int i = 0; i < 3; i++) {
    float ahead = look * (0.4 + 0.3 * float(i));
    vec2 at = rimAt + dir * ahead;
    seen += (around(at, mirrorShape.z) * 0.4 + around(at + across, mirrorShape.z) * 0.3 + around(at - across, mirrorShape.z) * 0.3) * uSeen[i];
    if (mirrors) {
      vec2 below = rimAt - dir * min(ahead, inside);
      under += (around(below, mirrorShape.z) * 0.4 + around(below + across, mirrorShape.z) * 0.3 + around(below - across, mirrorShape.z) * 0.3) * uSeen[i];
    }
  }
  vec3 lies = abs(under - uSurface);
  under = mix(uSurface, under, smoothstep(uUnder.x, uUnder.y, max(max(lies.r, lies.g), lies.b)));
  // The light is white where it lands; the far side and the bottom are lit by what bounces back
  // from the surroundings, and take their colour (white from anything dark or grey).
  float seenMax = max(max(seen.r, seen.g), seen.b);
  vec3 bounce = mix(vec3(1.0), seen / max(seenMax, 1e-3), smoothstep(0.08, 0.5, seenMax) * uBounce.y);
  vec3 rimCol = mix(vec3(1.0), bounce, down * 0.6);
  rimCol = mix(rimCol, bounce * uBounce.x, back * 0.85);
  glass += rimCol * (rimLine * rimDir * uRim + fresnel * front * uFresnel * step(0.001, uRim)) * lit;

  // Reflection: the rim mirrors what differs from what the glass lies on (the page's surface, or
  // the picture under it). A neighbour of another colour shows on the rim that faces it; a darker
  // one dims it a little. What lies under the glass itself shows through it and is mirrored
  // nowhere: the tint covers the glass to its edge.
  // (uMirror: on the line, in the band inside it, that band's depth, the dimming. uSeen.w: the gain.)
  // much: how far what is seen differs from what is under; hue: that difference at full strength.
  vec3 differs = (seen - under) * uSeen.w;
  float much = max(max(abs(differs.r), abs(differs.g)), abs(differs.b));
  vec3 hue = differs / max(much, 1e-4);
  much = min(much, 1.0);
  // On the rim it is the rim light's own line, no thicker; the band begins inside that line.
  float band = pow(1.0 - into, uFall) * uMirror.y * smoothstep(0.0, rimW * 1.8, -dist);
  float mirror = min(lit * max(rimLine * uMirror.x, band), 1.0) * much * mirrorShare;
  // What it lacks of the colour under the glass is taken out of the glass; then the glass is
  // lifted towards the neighbour's colour: dark glass mirrors it on any page.
  glass *= 1.0 - max(-hue, 0.0) * mirror * uMirror.w;
  glass += max(clamp(under + hue, 0.0, 1.0) - glass, 0.0) * mirror;

  // Glow: light let in at one point, fading smoothly with distance. It brightens whatever glass
  // is near, evenly from the middle to the rim, a melted blob included (the halo is above),
  // unless the light is kept to the body (uGlowBlob: how much of it the blob takes).
  // Melted, the light of a press on a neighbour runs on into this side of the bridge.
  float glassL = max(dot(glass, vec3(0.2126, 0.7152, 0.0722)), 1e-4);
  float glowHere = glowAt * mix(uGlowBlob, 1.0, lit);
  if (uNearCount > 0.0) glowHere = glowHere * ownLight + glowNear;
  glass *= pow(glassL, 1.0 / (1.0 + glowHere)) / glassL;

  // Pointer light (LIGHT): white laid over the glass, strongest where the press landed and falling
  // off evenly to nothing at its radius. (uLight: its centre, its radius, how white.)
  float white = uLight.w > 0.0 ? uLight.w * max(1.0 - length(local - uLight.xy) / max(uLight.z, 1e-3), 0.0) : 0.0;
  if (uNearCount > 0.0) white = white * ownLight + lightNear;
  if (white > 0.0) glass = mix(glass, vec3(1.0), min(white, 1.0));

  // Caustic: warm light gathering inside the bottom edge.
  glass += vec3(1.0, 0.92, 0.86) * smoothstep(0.72, 0.98, depth) * down * uCaustic * lit;

  // Bordered body (outline buttons): a flat line just inside the edge.
  glass = mix(glass, lineColor, smoothstep(-lineWidth - aa, -lineWidth + aa, dist) * lineAlpha);
  // An outline on the very edge, over that line: what is left of the line shows just inside it.
  if (uOutlineWidth > 0.0) glass = mix(glass, uOutline.rgb, smoothstep(-uOutlineWidth - aa, -uOutlineWidth + aa, dist) * uOutline.a);
  // The light on a bezel's rim (Glisse's, as iOS draws it): a line brightest at the very edge
  // and gone 1.22px in, slightly bowed. A light from the upper left lights the left side and the
  // top, its echo the right side and the bottom; it fades out over the corners between and is a
  // little wider on the two it faces.
  if (uBezelShine > 0.0) {
    float toLight = abs(dir.x + dir.y);
    float along = max(-dist, 0.0) / (1.22 * uCssPx * sqrt(max(1.0, toLight)));
    if (along < 1.0) glass = mix(glass, vec3(1.0), uBezelShine * pow(min(1.0, toLight), 1.5) * (1.0 - pow(along, 1.5)));
  }
  // ...and the line of a blob with its own glass, in its own shade.
  glass = mix(glass, vec3(uBlobLine.w), smoothstep(-uBlobLine.x - aa, -uBlobLine.x + aa, dist) * uBlobLine.y * own);
  vec4 col = mix(outsideCol, vec4(clamp(glass, 0.0, 1.0), 1.0), mask * cover);
  // Front layer (selected labels) sits on the frosted pill and fades as the lens clears.
  vec4 fg = texture(uFront, gl_FragCoord.xy / uSize) * mask * cover * uFrost * step(0.5, uTextured);
  outColor = fg + col * (1.0 - fg.a);
}
`;function Bs(){const o=document.createElement("canvas"),e=o.getContext("webgl2",{alpha:!0,premultipliedAlpha:!0,antialias:!1});if(!e)return null;const l=(t,a)=>{const r=e.createShader(t);return r?(e.shaderSource(r,a),e.compileShader(r),r):null},u=l(e.VERTEX_SHADER,Ts),c=l(e.FRAGMENT_SHADER,Rs),d=e.createProgram();if(!u||!c||!d)return null;if(e.attachShader(d,u),e.attachShader(d,c),e.linkProgram(d),!e.getProgramParameter(d,e.LINK_STATUS)){for(const t of[u,c])e.getShaderParameter(t,e.COMPILE_STATUS)||console.warn("[liquid-glass] shader failed to compile",e.getShaderInfoLog(t));return null}e.useProgram(d),e.bindBuffer(e.ARRAY_BUFFER,e.createBuffer()),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),e.STATIC_DRAW);const y=e.getAttribLocation(d,"a");e.enableVertexAttribArray(y),e.vertexAttribPointer(y,2,e.FLOAT,!1,0,0);const M=()=>{const t=document.createElement("canvas");return{canvas:t,ctx:t.getContext("2d")}},A=t=>{e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,t?e.LINEAR_MIPMAP_LINEAR:e.LINEAR)},E=t=>{const a=e.createTexture();return e.bindTexture(e.TEXTURE_2D,a),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,1,1,0,e.RGBA,e.UNSIGNED_BYTE,new Uint8Array(4)),A(t),t&&e.generateMipmap(e.TEXTURE_2D),a},m=M(),b=(t,a,r,i)=>t.tex&&t.w===a&&t.h===r?(e.bindTexture(e.TEXTURE_2D,t.tex),!1):(t.tex&&e.deleteTexture(t.tex),t.tex=e.createTexture(),e.bindTexture(e.TEXTURE_2D,t.tex),A(i),e.texStorage2D(e.TEXTURE_2D,i?Math.floor(Math.log2(Math.max(a,r)))+1:1,e.RGBA8,a,r),t.w=a,t.h=r,!0),C=(t,a,r,i)=>{const n=a.width,h=a.height;if(b(t,n,h,r)&&(i=null),i&&m.ctx){const s=Math.min(n,Math.max(m.canvas.width,i.w)),w=Math.min(h,Math.max(m.canvas.height,i.h));(m.canvas.width!==s||m.canvas.height!==w)&&(m.canvas.width=s,m.canvas.height=w),i={x:Math.min(i.x,n-s),y:Math.min(i.y,h-w),w:s,h:w};const R=m.ctx;R.globalCompositeOperation="copy",R.imageSmoothingEnabled=!1,R.drawImage(a,i.x,i.y,i.w,i.h,0,0,i.w,i.h),e.texSubImage2D(e.TEXTURE_2D,0,i.x,h-i.y-i.h,e.RGBA,e.UNSIGNED_BYTE,m.canvas)}else i=null,e.texSubImage2D(e.TEXTURE_2D,0,0,0,e.RGBA,e.UNSIGNED_BYTE,a);return r&&e.generateMipmap(e.TEXTURE_2D),i??null},P=M(),_=M();if(!P.ctx||!_.ctx)return null;const Z=12,fe=new Map;let ue=0;const k=(t,a)=>{const r=M();return r.canvas.width=t,r.canvas.height=a,r},I=(t,a,r,i)=>{const n=`${t}x${a}|${r}x${i}`;let h=fe.get(n);if(!h){if(fe.size>=Z){let s="",w=1/0;for(const[D,U]of fe)U.used<w&&([s,w]=[D,U.used]);const R=fe.get(s);for(const D of R?[R.back,R.front]:[])D&&(D.canvas.width=D.canvas.height=0);fe.delete(s)}fe.set(n,h={back:k(t,a),front:null,used:0})}return r&&!h.front&&(h.front=k(r,i)),h.used=++ue,h},Se={most:2},p=(t,a)=>{var n,h;const r=t.refraction;if(!r||(n=t.blob)!=null&&n.material||X(r.blurMix??1)<1)return 0;const i=Math.max(0,r.blur??0)*Math.min(1,Math.max(.05,((h=t.tune)==null?void 0:h.frostEdge)??1))*a;return i>0?X(Math.floor(Math.log2(i*.8)-.5),0,Se.most):0},se=new Map,ie=M();if(!ie.ctx)return null;const ve=[],le=new Map,ye=.5,_e=new Set,F=.25,T=2,Ne=document.createElement("canvas"),H=Ne.getContext("2d",{willReadFrequently:!0}),Ee=t=>{if(!H)return null;const a=Math.max(1,Math.round(t.width*F)),r=Math.max(1,Math.round(t.height*F));return(Ne.width<a||Ne.height<r)&&(Ne.width=Math.max(Ne.width,a),Ne.height=Math.max(Ne.height,r)),H.globalCompositeOperation="copy",H.imageSmoothingQuality="high",H.drawImage(t,0,0,t.width,t.height,0,0,a,r),H.getImageData(0,0,a,r).data},$=(t,a)=>{if(t.length!==a.length)return!0;for(let r=0;r<t.length;r++)if(Math.abs(t[r]-a[r])>T)return!0;return!1};let G;const We=()=>{if(G!==void 0)return G;G=null;const t=l(e.FRAGMENT_SHADER,ks),a=e.createProgram(),r=e.createFramebuffer();return!t||!a||!r||(e.attachShader(a,u),e.attachShader(a,t),e.bindAttribLocation(a,y,"a"),e.linkProgram(a),!e.getProgramParameter(a,e.LINK_STATUS))?null:(e.useProgram(a),e.uniform1i(e.getUniformLocation(a,"uWas"),4),e.uniform1i(e.getUniformLocation(a,"uNext"),5),e.useProgram(d),G={program:a,at:e.getUniformLocation(a,"uMix"),fbo:r,sure:!1})},me=t=>{[t.pic,t.next]=[t.next,t.pic],t.since=0},Gt=(t,a,r,i)=>{const n=We();if(!n)return me(t);if(e.activeTexture(e.TEXTURE4),e.bindTexture(e.TEXTURE_2D,t.was.tex),e.activeTexture(e.TEXTURE5),e.bindTexture(e.TEXTURE_2D,t.next.tex),e.activeTexture(e.TEXTURE2),b(t.pic,t.w,t.h,!0),e.bindFramebuffer(e.FRAMEBUFFER,n.fbo),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,t.pic.tex,0),!n.sure&&(n.sure=!0,e.checkFramebufferStatus(e.FRAMEBUFFER)!==e.FRAMEBUFFER_COMPLETE))return e.bindFramebuffer(e.FRAMEBUFFER,null),G=null,me(t);e.viewport(0,0,t.w,t.h),e.useProgram(n.program),e.uniform4f(n.at,t.dx,t.dy,a,0),e.drawArrays(e.TRIANGLES,0,3),e.bindFramebuffer(e.FRAMEBUFFER,null),e.useProgram(d),e.viewport(0,0,r,i),e.generateMipmap(e.TEXTURE_2D)},st=400,nt=2e3;let ze=!1,Et=!1;const rt={back:E(!0),front:E(!1)};e.activeTexture(e.TEXTURE3),e.bindTexture(e.TEXTURE_2D,rt.front),e.activeTexture(e.TEXTURE0);const Tt=120,Oe={reach:48,after:600};e.pixelStorei(e.UNPACK_FLIP_Y_WEBGL,!0),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!0),e.uniform1i(e.getUniformLocation(d,"uBack"),0),e.uniform1i(e.getUniformLocation(d,"uFront"),1),e.uniform1i(e.getUniformLocation(d,"uAround"),2);const kt={area:15e4,sigma:5,texel:2.5,most:3};e.uniform1i(e.getUniformLocation(d,"uFrostPic"),3);const mt=e.getUniformLocation(d,"uFrostPass");let pt=0;const de={tex:null,fbo:null,w:0,h:0,broken:!1},mo=(t,a)=>{if(de.broken)return!1;if(de.tex&&de.w>=t&&de.h>=a)return!0;const r=Math.max(de.w,t),i=Math.max(de.h,a);return de.tex&&e.deleteTexture(de.tex),de.tex=e.createTexture(),e.activeTexture(e.TEXTURE3),e.bindTexture(e.TEXTURE_2D,de.tex),A(!1),e.texStorage2D(e.TEXTURE_2D,1,e.RGBA8,r,i),de.fbo??(de.fbo=e.createFramebuffer()),e.bindFramebuffer(e.FRAMEBUFFER,de.fbo),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,de.tex,0),de.broken=e.checkFramebufferStatus(e.FRAMEBUFFER)!==e.FRAMEBUFFER_COMPLETE,e.bindFramebuffer(e.FRAMEBUFFER,null),de.w=r,de.h=i,!de.broken},S=new Map,Zt=t=>(S.has(t)||S.set(t,e.getUniformLocation(d,t)),S.get(t)??null),Pe=[],Qe=[],Rt=[],v=(t,a,r,i,n)=>{Qe.push(t),Rt.push(r===void 0?1:i===void 0?2:n===void 0?3:4),Pe.push(a,r??0,i??0,n??0)},we=new Map,Co=()=>{for(let t=0;t<Qe.length;t++){const a=t*4,r=Pe[a],i=Pe[a+1],n=Pe[a+2],h=Pe[a+3];let s=we.get(Qe[t]);if(s&&s[0]===r&&s[1]===i&&s[2]===n&&s[3]===h)continue;s?[s[0],s[1],s[2],s[3]]=[r,i,n,h]:we.set(Qe[t],s=[r,i,n,h]);const w=Zt(Qe[t]);Rt[t]===1?e.uniform1f(w,r):Rt[t]===2?e.uniform2f(w,r,i):Rt[t]===3?e.uniform3f(w,r,i,n):e.uniform4f(w,r,i,n,h)}},Vo=new WeakMap,it=new Set,eo=window.matchMedia("(prefers-reduced-motion: reduce)");let Bt=!1;const to=document.createElement("canvas");to.width=to.height=1;const gt=to.getContext("2d",{willReadFrequently:!0}),oo=/^(?:#[0-9a-f]{3,8}|(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^()]*\)|black|white|transparent)$/i,Ct=new Map,ao=t=>{if(!gt)return[1,1,1,1];const a=oo.test(t)&&!/currentcolor/i.test(t),r=a?Ct.get(t):void 0;if(r)return[r[0],r[1],r[2],r[3]];const i=document.createElement("span");i.style.color=t,document.body.appendChild(i);const n=getComputedStyle(i).color;i.remove(),gt.clearRect(0,0,1,1),gt.fillStyle=n,gt.fillRect(0,0,1,1);const[h,s,w,R]=gt.getImageData(0,0,1,1).data;return a&&(Ct.size>400&&Ct.clear(),Ct.set(t,[h/255,s/255,w/255,R/255])),[h/255,s/255,w/255,R/255]},pe={x:0,y:0,active:!1,moved:!1,mix:0},Be={x:0,y:0,over:null,id:-1},Ae=new Map;let xt=!1;const qe=t=>t.canvas.parentElement,Lo=t=>!!t.blob&&Math.abs(Be.x-(t.sx-t.bodyX+t.blob.x))<=t.blob.hx&&Math.abs(Be.y-(t.sy+t.blob.y))<=t.blob.hy,Ao=(t,a)=>{if((Math.abs(Be.x-a.sx)>a.hx||Math.abs(Be.y-a.sy)>a.hy)&&!Lo(a))return!1;if(a.free)return!0;const r=qe(t);return!!r&&Be.over instanceof Node&&r.contains(Be.over)&&!r.matches(':disabled, [data-disabled], [aria-disabled="true"]')},Ko=t=>{const a=qe(t);for(const[r,i]of Ae){const n=qe(r);if(r!==t&&!i.free&&r.visible&&a&&n&&n!==a&&a.contains(n)&&Ao(r,i))return!1}return!0},Fo=(t,a,r)=>{const i=Ae.get(t);if(!i)return!1;const n=i.press||i.key,h=n?Ft.press:0;if(r){const s=i.glow.x!==h;return i.glow.x=h,i.glow.v=0,s}return St(i.glow,h,n?{omega:2*Math.PI/Math.max(Ft.rise,.01),zeta:X(1-Ft.riseBounce,.05,1)}:{omega:2*Math.PI/Math.max(Ft.fade,.01),zeta:1},a)},Te=":is([role=option],[role=menuitem],[data-glass-item],[data-glass-pick])",dt=new Map,$e=(t,a=!1)=>{if(a)return{...$e(t),...vs};if(t<=0)return jo;if(t>=1)return fa;const r={...jo};for(const i of Object.keys(r))r[i]=Je(jo[i],fa[i],t);return r},so=(t,a,r,i,n,h=!1,s=!1)=>{const w=qe(t);if(!w)return null;let R=dt.get(t);R||dt.set(t,R={glow:{x:0,v:0},spread:{x:0,v:0},x:0,y:0,hold:0,level:0,small:0,height:0,by:-1,key:!1,choice:!1,halo:!1,brief:!1});const D=w.getBoundingClientRect();R.glow.x<.08&&(R.spread.x=R.spread.v=0),R.x=a===void 0?0:X(a-(D.left+D.width/2),-D.width/2,D.width/2),R.y=r===void 0?0:X(r-(D.top+D.height/2),-D.height/2,D.height/2),R.choice=!!i,R.halo=h,R.brief=s,R.height=(i??n??w).offsetHeight,R.small=i?0:1-zt(2,2.4,(n??w).offsetWidth/Math.max(R.height,1));const U=$e(R.small,R.brief);return R.level=Math.min(Math.max(R.glow.x,0)+(i?U.select:1),U.stack),R.hold=U.hold,Y(),R},Jo=(t,a,r)=>{const i=dt.get(t);if(!i)return!1;if(r){const D=i.glow.x!==0;return i.glow.x=i.glow.v=i.spread.x=i.spread.v=i.hold=0,D}const n=i.by!==-1||i.key||i.hold>0,h=i.hold>0;i.hold=Math.max(0,i.hold-a);const s=$e(i.small,i.brief),w=St(i.glow,n?i.level:0,{omega:n?s.riseSpeed:s.fadeSpeed,zeta:1},a),R=St(i.spread,n||i.glow.x>.004?1:0,{omega:s.spreadSpeed,zeta:1},a);return h||w||R&&i.glow.x>.004},no=t=>{const a=dt.get(t);if(!a||a.glow.x<=.004)return;const r=$e(a.small,a.brief),i=Math.max(.5,t.grow??1),n=X(a.spread.x),h=a.choice?r.selectReach+r.selectSpread*n:r.reach+r.spread*n;return{x:a.x/i,y:a.y/i,r:a.height*h,amount:Math.max(0,a.glow.x)*r.amount,blob:1,halo:a.halo?{around:"body",amount:r.halo}:void 0}},ht=new Map,No=t=>{let a=ht.get(t);return a||ht.set(t,a={x:{x:0,v:0},y:{x:0,v:0},by:null,driftX:0,driftY:0,own:null,moved:"",scaled:""}),a},Ze=(t,a)=>{const r=t.getBoundingClientRect();return{x:r.left+r.width/2-a.x.x,y:r.top+r.height/2-a.y.x}},Po=(t,a)=>{a.by=null,t.held=!1},Qo=(t,a,r)=>{const i=ht.get(t);if(!i&&t.grow===void 0)return!1;const n=qe(t);if(!n)return!1;const h=i??No(t);h.by&&t.pull!==!0&&Po(t,h);let s=1,w=1,R=!1;if(r)h.x.x=h.x.v=h.y.x=h.y.v=h.driftX=h.driftY=0;else if(h.by||h.x.x!==0||h.y.x!==0||h.x.v!==0||h.y.v!==0||h.driftX!==0||h.driftY!==0){const ee=Math.max(n.offsetWidth,1),j=Math.max(n.offsetHeight,1),re=Math.max(ee,j),J=re<=Le.smallUntil;let xe=0,O=0;const z=h.by;if(z){const Re=Ze(n,h),bt=J?z.nowX-z.x-(Re.x-z.cx):z.nowX-X(z.nowX,Re.x-ee/2,Re.x+ee/2),ft=J?z.nowY-z.y-(Re.y-z.cy):z.nowY-X(z.nowY,Re.y-j/2,Re.y+j/2),At=J?Le.smallReach+Le.smallReachPerPx*re:Math.min(Le.reachMax,Le.reach+Le.reachPerPx*re);xe=Wa(bt,At,Le.resistance),O=Wa(ft,At,Le.resistance),a>0&&(h.driftX+=((Re.x-z.lastX)/a-h.driftX)*Math.min(1,a*Le.driftIn),h.driftY+=((Re.y-z.lastY)/a-h.driftY)*Math.min(1,a*Le.driftIn)),z.lastX=Re.x,z.lastY=Re.y}else h.driftX=Math.abs(h.driftX)<1?0:h.driftX*Math.exp(-a*Le.driftOut),h.driftY=Math.abs(h.driftY)<1?0:h.driftY*Math.exp(-a*Le.driftOut);const Me=z?{omega:2*Math.PI/(Le.follow+Le.followPerPx*z.size),zeta:1}:{omega:2*Math.PI/Le.release,zeta:1-Le.releaseBounce},ce=St(h.x,xe,Me,a),Ue=St(h.y,O,Me,a),He=J?Le.smallStretchMax:Le.stretchMax,V=(Re,bt,ft)=>Math.min(He,Le.stretch*Math.abs(Re.x)/bt+Le.stretchPerSpeed*Math.abs(Re.v)+Le.stretchPerDrift*Math.abs(ft)),q=V(h.x,ee,h.driftX),Xe=V(h.y,j,h.driftY);s=(1+q)/Math.sqrt(1+Xe),w=(1+Xe)/Math.sqrt(1+q),R=!!z||ce||Ue||h.driftX!==0||h.driftY!==0}const D=Math.abs(h.x.x)>.01||Math.abs(h.y.x)>.01,U=`${h.x.x.toFixed(3)}px`,B=`${h.y.x.toFixed(3)}px`,x=D?h.own?`calc(${h.own[0]} + ${U}) calc(${h.own[1]??"0px"} + ${B})`:`${U} ${B}`:"",f=t.grow??1,L=Math.abs(s-1)<1e-4&&Math.abs(w-1)<1e-4,N=L?f===1?"":f.toFixed(4):`${(f*s).toFixed(5)} ${(f*w).toFixed(5)}`;(x!==h.moved||N!==h.scaled)&&(R=!0),x!==h.moved&&(n.style.translate=h.moved=x),N!==h.scaled&&(n.style.scale=h.scaled=N);const te=t.pulled??(t.pulled={x:0,y:0,sx:1,sy:1});return te.x=D?h.x.x:0,te.y=D?h.y.x:0,te.sx=L?1:s,te.sy=L?1:w,R},Do=t=>{const a=pe.x-t.screenX,r=pe.y-t.screenY,i=Math.hypot(a,r),n=t.cursorLight?pe.mix:0;return{aim:n>0&&i>.5?Math.round(Math.atan2(r,a)*(360/Math.PI))*Math.PI/360:-Math.PI/2,mix:n}},zo=(t,a)=>{const r=a.pointerLight!==!1?X(t.glow.x):0;if(r<=0)return null;const i=.2126*a.surface[0]+.7152*a.surface[1]+.0722*a.surface[2],n=t.onBlob&&t.blob?Math.max(t.blob.hx,t.blob.hy):Math.max(a.hx,a.hy),h=X(Ft.size*2*n,Ft.sizeMin,Math.max(Ft.sizeMin,Ft.sizeMax));return[t.x,t.y,h,r*X(Je(Ft.strengthDark,Ft.strength,zt(.25,.6,i)))]},K=4,et=Array.from({length:K},(t,a)=>["uNear","uNearShape","uNearTint","uNearLine","uNearLook","uNearShade","uNearMirror","uNearGlow","uNearLight"].map(r=>`${r}[${a}]`)),Ie=Array.from({length:K},(t,a)=>`uNearPair[${a}]`),Ce=et[0].length*4+2,Ge=t=>{var a;return t.refraction?t.strength*Math.max(0,((a=t.tune)==null?void 0:a.mirror)??1)*X((1-t.refraction.frost)/.4):0},tt=t=>{const a=t.reflection?X(t.reflection.height*oe.reach,oe.reachMin,Math.max(oe.reachMin,oe.reachMax)):0;return{deep:Math.max(.01,oe.depth)*Math.max(1,Math.min(t.hx,t.hy,a||1/0)),reach:Ge(t)>0&&t.reflection?a:0,soft:Math.max(0,oe.soft)*a}},De=new Map;let Ot=new Set,Lt=!1;const po=(t,a)=>{const r=qe(t);if(!r||!a||a.width<2||a.height<2)return null;const i=a.scale&&a.scale>0?a.scale:1,n=Math.max(0,Math.min(a.radius,a.hx-.5,a.hy-.5)),h=a.refraction?(a.band??0)*a.unit:0;return{v:t,m:a,host:r,g:i,sx:a.screenX,sy:a.screenY,x:a.screenX+a.bodyX*i,y:a.screenY,hx:Math.max(a.hx,.5*a.unit)*i,hy:Math.max(a.hy,.5*a.unit)*i,r:n*i,fr:Math.min(Math.max(n,h),Math.max(0,Math.min(a.hx,a.hy)-.5))*i,rest:Yo*a.unit*i,du:a.unit*i}},go=t=>Number.parseInt(getComputedStyle(t).zIndex)||0,je=(t,a,r,i,n)=>{const h=1/t.du,s=a.m,w=s.refraction,R=s.border?Math.max(0,s.borderWidth??1):0,D=s.border??s.color;n.push((a.x-t.sx)*h,(a.y-t.sy)*h,a.hx*h,a.hy*h),n.push(a.r*h,a.fr*h,Math.max(r*h,.001),Math.max(s.bevel,2)*a.du*h),n.push(s.color[0],s.color[1],s.color[2],w?X(w.frost):0),n.push(D[0],D[1],D[2],R>0?X(s.borderAlpha??1):0),n.push(((w==null?void 0:w.refract)??0)*a.du*h,w?1:0,R*a.g*h,Do(s).aim),n.push(s.shadow*s.strength,s.shadowSoftness*a.du*h,s.shadowOffset*a.du*h,a.du*h);const U=tt(s),B=Ge(t.m);n.push(U.deep*a.g*h,U.reach*a.g*h,U.soft*a.g*h,B>0?Ge(s)/B:0);const x=s.glow??no(a.v);x?n.push((a.sx+x.x*a.g-t.sx)*h,(a.sy+x.y*a.g-t.sy)*h,x.r*a.g*h,Math.max(0,x.amount)):n.push(0,0,1,0);const f=Ae.get(a.v),L=f?zo(f,s):null;L?n.push((a.sx+L[0]*a.g-t.sx)*h,(a.sy+L[1]*a.g-t.sy)*h,L[2]*a.g*h,L[3]):n.push(0,0,1,0);const[N,te]=[go(t.host),go(a.host)];n.push((N!==te?te>N:t.host.compareDocumentPosition(a.host)&Node.DOCUMENT_POSITION_FOLLOWING)?1:0,i)},ut=t=>{const a=[],r=new Set;for(const s of it){if(s.button!==!0||!s.visible)continue;r.add(s);let w=t.get(s);w===void 0&&t.set(s,w=s.lens(!1));const R=po(s,w);R&&a.push(R)}Ot=r;const i=new Set,n=new Set,h=new Set;for(const s of a){const w=[];for(const x of a){if(x===s||s.host.contains(x.host)||x.host.contains(s.host))continue;const f=os(Math.min(s.rest,x.rest));if(f<=0)continue;const L=Math.max(Math.abs(x.x-s.x)-s.hx-x.hx,Math.abs(x.y-s.y)-s.hy-x.hy),N=f*(1-zt(.5,1,L/f));N>.05&&w.push({b:x,gap:L,k:N,join:(1-zt(f/4,f/2,L))*X(Qt.light)})}w.sort((x,f)=>x.gap-f.gap);const R=[],D=[];for(const{b:x,k:f,join:L}of w.slice(0,K))je(s,x,f,L,R),D.push(x.host);const U=De.get(s.v);(((U==null?void 0:U.length)??0)!==R.length||R.some((x,f)=>x!==U[f]))&&i.add(s.v),R.length?(De.set(s.v,R),h.add(s.v)):De.delete(s.v);const B=s.v.near??[];(B.length!==D.length||D.some(x=>!B.includes(x)))&&(s.v.near=D.length?D:void 0,n.add(s.v))}for(const s of[...De.keys()])h.has(s)||(De.delete(s),i.add(s));return{changed:i,regrouped:n}},It={grain:32,most:.85},xo=(t,a,r,i,n,h)=>{var re,J;const s=a.refraction;if(!(s!=null&&s.part)||h||(s.blur??0)>0||(s.radial??0)>0||s.bezel&&s.bezel.depth>0||s.magnify<=-1||a.blob||a.droplet&&a.droplet.r>0||(re=a.droplets)!=null&&re.length||t.button===!0&&Qt.on&&((J=De.get(t))!=null&&J.length))return null;const w=a.unit,R=s.magnify>=0?1:1/(1+s.magnify),D=Math.max(a.hx,w/2)+2,U=Math.max(a.hy,w/2)+2,B=Math.abs(s.refract)*(1+.35*Math.abs(s.dispersion))*w,x=Math.max(s.blurCenter,s.blurEdge)+Math.log2(Math.max(w*r/2.27,.001)),f=2**(Math.ceil(Math.max(x,0))+2)+4,L=(xe,O,z)=>{const Me=Math.max(0,Math.floor(X(xe*r,0,z)-f)),ce=Math.min(z,Math.ceil(X(O*r,0,z)+f)),Ue=Math.min(z,Math.ceil((ce-Me)/It.grain)*It.grain);return[Math.max(0,Math.min(Me,z-Ue)),Ue]},[N,te]=L(a.cx+Math.min(0,R*(a.bodyX-D))-B,a.cx+Math.max(0,R*(a.bodyX+D))+B,i),[ee,j]=L(a.cy-R*U-B,a.cy+R*U+B,n);return te*j<It.most*i*n?{x:N,y:ee,w:te,h:j}:null},wo=(t,a)=>!t||!!a&&t.x<=a.x&&t.y<=a.y&&t.x+t.w>=a.x+a.w&&t.y+t.h>=a.y+a.h,ke={pad:3,most:.85},lt=(t,a,r,i,n,h)=>{var re;if(n||h||t.blob||t.droplet&&t.droplet.r>0||(re=t.droplets)!=null&&re.length)return null;const s=t.unit,w=Math.max(t.hx/s,.5),R=Math.max(t.hy/s,.5);let D=w,U=R,B=R;if(t.shadow*t.strength>0){const J=t.shadowSoftness,xe=t.shadowOffset;if(!(J>0)||!Number.isFinite(xe))return null;D=w+1.5*J,U=R+Math.max(0,J-xe,1.5*J-1.6*xe),B=R+Math.max(0,J+xe,1.5*J+1.6*xe)}const x=s*a,f=(t.cx+t.bodyX)/s,L=t.cy/s,N=Math.max(0,Math.floor((f-D)*x)-ke.pad),te=Math.min(r,Math.ceil((f+D)*x)+ke.pad),ee=Math.max(0,Math.floor((L-U)*x)-ke.pad),j=Math.min(i,Math.ceil((L+B)*x)+ke.pad);return te>N&&j>ee&&(te-N)*(j-ee)<ke.most*r*i?{x:N,y:ee,w:te-N,h:j-ee}:null},bo=(t,a,r,i,n=!1,h=!1)=>{var va,ya,Ma,Sa,Ea,Ta,ka,Ra,Ba,Ca,La,Aa;const s=i!==void 0?i:t.lens(a);let w=Vo.get(t);if(w||Vo.set(t,w={sent:[],box:""}),!s||s.width<2||s.height<2){t.ctx.clearRect(0,0,t.canvas.width,t.canvas.height),w.sent.length=0;return}const R=`${s.left}|${s.top}|${s.width}|${s.height}`;if(R!==w.box){w.box=R;const g=t.canvas.style;g.left=`${s.left}px`,g.top=`${s.top}px`,g.width=`${s.width}px`,g.height=`${s.height}px`}const D=Math.min(window.devicePixelRatio||1,2),U=Math.max(2,Math.round(s.width*D)),B=Math.max(2,Math.round(s.height*D));(t.canvas.width!==U||t.canvas.height!==B)&&(t.canvas.width=U,t.canvas.height=B,w.sent.length=0);const x=s.unit,f=s.refraction;let L=!0,N,te;const ee=!!f&&f.paint.length>1,j=p(s,D),re=f!=null&&f.part?xo(t,s,D,U,B,j):null;if(f){N=se.get(t),N||se.set(t,N={back:{tex:null,w:0,h:0},front:{tex:null,w:0,h:0},w:0,h:0,skip:0,at:0,held:null,near:-1/0});const g=performance.now(),Ve=N.w===U&&N.h===B&&N.skip===j,Ye=wo(N.held,re);pe.active&&Math.abs(pe.x-s.screenX)<=s.width/2+Oe.reach&&Math.abs(pe.y-s.screenY)<=s.height/2+Oe.reach&&(N.near=g);const ct=h&&g-N.near>Oe.after;if(L=!r&&Ve&&Ye&&(n||ct||g-N.at<Tt),!L){const yt=j?Math.max(2,Math.ceil(U/2**j)):U,Mt=j?Math.max(2,Math.ceil(B/2**j)):B,Fe=I(yt,Mt,ee?U:0,ee?B:0);Fe.back.ctx.setTransform(1,0,0,1,0,0),Fe.back.ctx.clearRect(0,0,yt,Mt),j?Fe.back.ctx.setTransform(yt/s.width,0,0,Mt/s.height,0,0):Fe.back.ctx.setTransform(D,0,0,D,0,0),ee&&Fe.front&&(Fe.front.ctx.setTransform(1,0,0,1,0,0),Fe.front.ctx.clearRect(0,0,U,B),Fe.front.ctx.setTransform(D,0,0,D,0,0)),L=f.paint(Fe.back.ctx,(Fe.front??_).ctx)===!1&&Ve&&Ye,L||(te=Fe,N.w=U,N.h=B,N.skip=j,N.at=g)}}Pe.length=Qe.length=Rt.length=0;const J=f?X((1-f.frost)/.4):0,xe=s.strength*Math.max(0,((va=s.tune)==null?void 0:va.mirror)??1)*J,O=xe>.001?s.reflection:void 0;if(a&&s.reflection&&!O){const g=le.get(t);g&&(g.due=!0)}let z,Me=!1,ce,Ue=-1;if(O){let g=le.get(t);g||(We(),le.set(t,g={pic:{tex:null,w:0,h:0},was:{tex:null,w:0,h:0},next:{tex:null,w:0,h:0},since:0,over:0,even:!1,dx:0,dy:0,glance:null,w:0,h:0,at:0,left:0,top:0,reach:0,due:!0,timer:0,busy:!1})),ce=g;const Ve=g,Ye=X(O.height*oe.reach,oe.reachMin,Math.max(oe.reachMin,oe.reachMax)),ct=Math.max(2,Math.ceil((s.width+2*Ye)*ye)),yt=Math.max(2,Math.ceil((s.height+2*Ye)*ye)),Mt=performance.now();if((a||O.live&&r||g.w!==ct||g.h!==yt||g.reach!==Ye)&&(g.due=!0),!(g.due&&g.w&&t.around==="moving"&&!O.live)){if(g.due&&g.w&&ze&&!O.live&&Mt-g.at<nt)g.busy=!0;else if(g.due&&g.w&&Mt-g.at<st)g.timer||(g.timer=window.setTimeout(()=>{Ve.timer=0,le.get(t)===Ve&&(t.repaint=!0,Y())},st-(Mt-g.at)));else if(g.due){g.due=!1,(ie.canvas.width!==ct||ie.canvas.height!==yt)&&(ie.canvas.width=ct,ie.canvas.height=yt);const Fe=ie.ctx;Fe.setTransform(1,0,0,1,0,0),Fe.clearRect(0,0,ct,yt),Fe.setTransform(ye,0,0,ye,Ye*ye,Ye*ye),O.paint(Fe,Ye),z=g,g.since&&Mt-g.since>=g.over&&me(g);const Fa=Math.max(0,O.live?Math.min(oe.fade,st):oe.fade),Na=g.pic.tex!==null&&g.w===ct&&g.h===yt&&g.reach===Ye,ia=Fa>0?Ee(ie.canvas):null;Na&&ia&&g.glance&&$(ia,g.glance)&&We()?(Me=!0,g.since=Mt,g.over=Fa,g.even=!!O.live,g.dx=(s.left-g.left)*ye/ct,g.dy=-(s.top-g.top)*ye/yt):Na||(g.since=0),g.glance=ia,g.w=ct,g.h=yt,g.at=Mt,g.left=s.left,g.top=s.top,g.reach=Ye,ve.push(g),L=!1}}if(g.since){L=!1;const Fe=(Mt-g.since)/g.over;Ue=Fe>=1?1:g.even?Fe:.5-.5*Math.cos(Math.PI*Fe),Fe<1&&_e.add(t)}v("uAroundBox",(g.left-s.left-g.reach)/x,(g.top-s.top-g.reach)/x,g.w/ye/x,g.h/ye/x),v("uAroundScale",ye*x),v("uReach",Ye/x)}else v("uAroundBox",0,0,1,1),v("uAroundScale",1),v("uReach",0);v("uTextured",f?1:0),v("uRefract",(f==null?void 0:f.refract)??0),v("uMag",(f==null?void 0:f.magnify)??0),v("uDisp",(f==null?void 0:f.dispersion)??0),v("uBlurCenter",(f==null?void 0:f.blurCenter)??0),v("uBlurEdge",(f==null?void 0:f.blurEdge)??0),v("uBlurShift",Math.log2(Math.max(x*D/2.27,.001))),v("uFrost",(f==null?void 0:f.frost)??0),v("uBackSkip",j),v("uFrostBlur",Math.max(0,(f==null?void 0:f.blur)??0)/x),v("uFrostMix",X((f==null?void 0:f.blurMix)??1));const He=Math.max(0,(f==null?void 0:f.radial)??0);v("uRadial",He*window.innerWidth/x,He*window.innerHeight/x);const V=f!=null&&f.bezel&&f.bezel.depth>0?f.bezel:void 0;v("uBezel",V?V.depth/x:0,V?V.bend/x:0,V?X(V.zoom??1,.25,8):1,V?Math.max(0,V.split??0):0),v("uBezelShine",V?X(V.shine??0):0),v("uCssPx",1/x),v("uSize",U,B),v("uUnit",x*D),v("uDevicePx",1/(x*D)),v("uCenter",s.cx/x,s.cy/x),v("uHalf",Math.max(s.hx/x,.5),Math.max(s.hy/x,.5));const q=Math.max(0,Math.min(s.radius,s.hx-.5,s.hy-.5)/x);v("uRadius",q);const Xe=f?V?V.depth/x:s.band??0:0;v("uBand",Xe);const Re=g=>Math.min(Math.max(g,Xe),Math.max(0,(Math.min(s.hx,s.hy)-.5)/x));v("uFieldRadius",Re(q));const[bt,ft,At,Xt]=s.corners?s.corners.map(g=>Math.max(0,Math.min(g,s.hx-.5,s.hy-.5)/x)):[q,q,q,q];v("uCorners",bt,ft,At,Xt),v("uFieldCorners",Re(bt),Re(ft),Re(At),Re(Xt)),v("uBodyX",s.bodyX/x),v("uDrop",(((ya=s.droplet)==null?void 0:ya.x)??0)/x,(((Ma=s.droplet)==null?void 0:Ma.r)??0)/x,(((Sa=s.droplet)==null?void 0:Sa.k)??0)/x);const vt=s.droplets,Xo=vt?Math.min($a.length,vt.length):0;v("uDropCount",Xo);for(let g=0;g<Xo;g++)v($a[g],vt[g].x/x,vt[g].y/x,vt[g].r/x,vt[g].k/x);const W=s.blob;v("uBlob",((W==null?void 0:W.x)??0)/x,((W==null?void 0:W.y)??0)/x,((W==null?void 0:W.hx)??0)/x,((W==null?void 0:W.hy)??0)/x),v("uBlobShape",((W==null?void 0:W.r)??0)/x,((W==null?void 0:W.k)??0)/x),v("uBlobNeck",(((Ea=W==null?void 0:W.neck)==null?void 0:Ea.x)??0)/x,(((Ta=W==null?void 0:W.neck)==null?void 0:Ta.w)??0)/x),v("uBlobFade",((ka=W==null?void 0:W.fade)==null?void 0:ka.amount)??0,((Ra=W==null?void 0:W.fade)==null?void 0:Ra.reach)??.5);const he=W==null?void 0:W.material;v("uBlobMat",X((he==null?void 0:he.frost)??0),Math.max(0,(he==null?void 0:he.blur)??0)/x,Math.max(.05,(he==null?void 0:he.bendCurve)??1.6),.35*Math.max(.05,(he==null?void 0:he.bendDepth)??1)),v("uBlobLine",Math.max(0,(he==null?void 0:he.borderWidth)??0)/x,X((he==null?void 0:he.borderAlpha)??0),he?1:0,X((he==null?void 0:he.borderShade)??1));const So=(he==null?void 0:he.color)??s.color;v("uBlobLook",So[0],So[1],So[2],Math.max(0,(he==null?void 0:he.saturation)??((Ba=s.tune)==null?void 0:Ba.saturation)??1)),v("uBevel",Math.max(s.bevel,2));const ge=s.tune??{};v("uRim",.55*s.strength*(ge.rim??1)),v("uCaustic",.08*s.strength*(ge.caustic??1)),v("uInner",.1*s.strength*(ge.inner??1)),v("uTopRefl",.3*s.strength*(ge.reflection??1)),v("uTopBase",.02*s.strength*(ge.reflection??1)),v("uRimWidth",Math.max(.05,ge.rimWidth??1)),v("uFresnel",.02*(ge.fresnel??1));const ot=s.reflection?X(s.reflection.height*oe.reach,oe.reachMin,Math.max(oe.reachMin,oe.reachMax)):0,Eo=Math.max(.01,oe.depth)*Math.max(1,Math.min(s.hx,s.hy,ot||1/0))/x;v("uMirror",X(oe.line)*xe,oe.band*xe,Eo,X(oe.dim)),v("uSoft",Math.max(0,oe.soft)*ot/x);const Kt=Math.max(oe.near+oe.mid+oe.far,.001);v("uSeen",oe.near/Kt,oe.mid/Kt,oe.far/Kt,Math.max(0,oe.gain)),v("uBounce",Math.max(0,oe.bounce),X(oe.tint)*J),v("uFall",Math.max(.05,oe.fall)),v("uUnder",Math.max(0,oe.under),Math.max(oe.under+.001,oe.underFull)),v("uBendCurve",Math.max(.05,ge.bendCurve??1.6)),v("uEdgeBand",.35*Math.max(.05,ge.bendDepth??1)),v("uSaturation",Math.max(0,ge.saturation??1)),v("uFrostEdge",Math.max(.05,ge.frostEdge??1)),v("uShadow",s.shadow*s.strength),v("uShadowSoft",s.shadowSoftness),v("uShadowOffset",s.shadowOffset),v("uShadowFlush",s.shadowFlush?1:0),v("uSurface",...s.surface),v("uColor",...s.color),v("uEdgeClear",s.edgeClear),v("uBorder",...s.border??s.color);const _o=s.outline&&s.outline.alpha>0?Math.max(0,s.outline.width):0;v("uBorderWidth",s.border?(Math.max(0,s.borderWidth??1)+_o)/x:0),v("uOutline",...((Ca=s.outline)==null?void 0:Ca.color)??s.color,_o?X(s.outline.alpha):0),v("uOutlineWidth",_o/x),v("uBorderAlpha",X(s.borderAlpha??1));const{aim:co,mix:ho}=Do(s);v("uLightDir",Math.cos(co),Math.sin(co)),v("uLightMix",ho);const ae=s.glow??no(t);v("uGlow",((ae==null?void 0:ae.x)??0)/x,((ae==null?void 0:ae.y)??0)/x,((ae==null?void 0:ae.r)??0)/x,Math.max(0,(ae==null?void 0:ae.amount)??0)),v("uGlowHalo",ae!=null&&ae.halo?ae.halo.around==="blob"&&W?2:1:0,X(((La=ae==null?void 0:ae.halo)==null?void 0:La.amount)??0)),v("uGlowBlob",X((ae==null?void 0:ae.blob)??1));let Q=Ae.get(t);const uo=s.lightOf&&s.lightOf!==t?Ae.get(s.lightOf):void 0;if(uo)Q={...uo,x:uo.x+uo.sx-uo.bodyX-s.screenX,y:uo.y+uo.sy-s.screenY};else if(s.pointerLight!==!1){if(!Q){const Ve=qe(t);Q={glow:{x:0,v:0},x:0,y:0,press:!1,key:!1,free:!!Ve&&getComputedStyle(Ve).pointerEvents==="none",sx:0,sy:0,hx:0,hy:0,bodyX:0,blob:null,onBlob:!1},Ae.set(t,Q)}Q.sx=s.screenX+s.bodyX,Q.sy=s.screenY,Q.hx=s.hx,Q.hy=s.hy,Q.bodyX=s.bodyX,Q.blob=W?{x:W.x,y:W.y,hx:W.hx,hy:W.hy}:null;const g=Q.press||Be.id!==-1&&Ao(t,Q)&&Ko(t);g!==Q.press&&(xt=!0,g&&(Q.x=Be.x-s.screenX,Q.y=Be.y-s.screenY,Q.onBlob=Lo(Q)&&(Math.abs(Be.x-Q.sx)>Q.hx||Math.abs(Be.y-Q.sy)>Q.hy))),Q.press=g}const Wo=Q?zo(Q,s):null;Wo?v("uLight",Wo[0]/x,Wo[1]/x,Wo[2]/x,Wo[3]):v("uLight",0,0,1,0);const Jt=t.button===!0&&Qt.on?De.get(t):void 0,ea=Jt?Math.min(K,Jt.length/Ce):0;v("uNearCount",ea),ea&&v("uNearFade",Math.max(.01,Qt.lightFade));for(let g=0;g<ea;g++){const Ve=et[g];for(let Ye=0;Ye<Ve.length;Ye++){const ct=g*Ce+Ye*4;v(Ve[Ye],Jt[ct],Jt[ct+1],Jt[ct+2],Jt[ct+3])}v(Ie[g],Jt[g*Ce+Ce-2],Jt[g*Ce+Ce-1])}if(L&&w.sent.length===Pe.length&&Pe.every((g,Ve)=>g===w.sent[Ve]))return;w.sent=Pe.slice(),(o.width<U||o.height<B)&&(o.width=Math.max(o.width,U),o.height=Math.max(o.height,B)),e.viewport(0,0,U,B),e.activeTexture(e.TEXTURE0),N&&te?N.held=C(N.back,te.back.canvas,!0,re):e.bindTexture(e.TEXTURE_2D,(N==null?void 0:N.back.tex)??rt.back),e.activeTexture(e.TEXTURE1),N&&(te!=null&&te.front)&&ee?C(N.front,te.front.canvas,!1):e.bindTexture(e.TEXTURE_2D,ee&&(N==null?void 0:N.front.tex)||rt.front),z&&Me?([z.pic,z.was]=[z.was,z.pic],e.activeTexture(e.TEXTURE5),C(z.next,ie.canvas,!0)):z&&(e.activeTexture(z.since?e.TEXTURE5:e.TEXTURE2),C(z.since?z.next:z.pic,ie.canvas,!0)),ce!=null&&ce.since&&(Ue>=1?me(ce):Gt(ce,Ue,U,B)),e.activeTexture(e.TEXTURE2),e.bindTexture(e.TEXTURE_2D,(ce==null?void 0:ce.pic.tex)||rt.back),Co();const xa=f&&!(W!=null&&W.material)?Math.max(0,f.blur??0)*Math.min(1,Math.max(.05,ge.frostEdge??1))*D:0,_t=xa>=kt.sigma&&4*s.hx*s.hy*D*D>=kt.area?Math.min(kt.most,Math.floor(xa/kt.texel)):0,wa=_t>=2?Math.ceil(U/_t)+1:0,ba=_t>=2?Math.ceil(B/_t)+1:0;if(_t>=2&&mo(wa,ba)){const g=1/(_t*de.w),Ve=1/(_t*de.h);e.activeTexture(e.TEXTURE3),e.bindTexture(e.TEXTURE_2D,rt.front),e.bindFramebuffer(e.FRAMEBUFFER,de.fbo),e.invalidateFramebuffer(e.FRAMEBUFFER,[e.COLOR_ATTACHMENT0]),e.viewport(0,0,wa,ba),e.uniform4f(mt,1,_t,g,Ve),e.drawArrays(e.TRIANGLES,0,3),e.bindFramebuffer(e.FRAMEBUFFER,null),e.viewport(0,0,U,B),e.bindTexture(e.TEXTURE_2D,de.tex),e.uniform4f(mt,2,_t,g,Ve),pt=2}else pt&&(e.uniform4f(mt,0,1,0,0),pt=0);const at=lt(s,D,U,B,ea,!!(ae!=null&&ae.halo));at&&(e.enable(e.SCISSOR_TEST),e.scissor(at.x,B-at.y-at.h,at.w,at.h)),e.drawArrays(e.TRIANGLES,0,3),t.ctx.clearRect(0,0,U,B),at?(e.disable(e.SCISSOR_TEST),t.ctx.drawImage(o,at.x,o.height-B+at.y,at.w,at.h,at.x,at.y,at.w,at.h)):t.ctx.drawImage(o,0,o.height-B,U,B,0,0,U,B),(Aa=t.drawn)==null||Aa.call(t)},Ht=new Set,ne=t=>{let a=!1;for(const r of[...Ht])r(t)?a=!0:Ht.delete(r);return a};let ro=!1,io=0;const Zo=t=>{const a=io?Math.min((t-io)/1e3,.03333333333333333):.016666666666666666;io=t,ro=ne(a),ro?requestAnimationFrame(Zo):io=0},vo=()=>{ro||!Ht.size||(ro=!0,requestAnimationFrame(Zo))};let Yt=0,Ut=0;const Oo=t=>{if(Yt=0,Bt)return;const a=Ut?Math.min((t-Ut)/1e3,1/30):1/60;Ut=t;const r=eo.matches,i=pe.active&&!r?1:0,n=pe.mix;pe.mix+=(i-pe.mix)*Math.min(1,a*6),Math.abs(pe.mix-i)<.002&&(pe.mix=i);const h=pe.moved||pe.mix!==n;pe.moved=!1;let s=pe.mix!==i;ze=Et||s,ne(a)&&(s=ze=!0);const w=[];let R=!1,D=!1,U=Lt;Lt=!1;for(const B of it){const x=B.step(a,r),f=Qo(B,a,r),L=x||f,N=Fo(B,a,r),te=Jo(B,a,r),ee=N||te;(L||ee)&&(s=ze=!0);const j=B.button===!0;j&&B.visible!==Ot.has(B)&&(U=!0);let re=_e.delete(B);if(!B.visible)continue;const J=B.repaint===!0;if(B.around==="changed"){const xe=le.get(B);xe&&R?D=!0:(B.around=void 0,xe&&(R=re=xe.due=!0))}if(L||ee||B.dirty||J||h||re){const xe=!(L||ee||B.dirty||J||h),O=B.dirty;B.dirty=!1,B.repaint=!1;const z=!(L||ee||O||J);j?w.push({v:B,refresh:O,repaint:L||O||J,kept:xe,lightOnly:z}):bo(B,O,L||O||J,void 0,xe,z)}}if(w.length||U){const B=new Map;for(const L of w)B.set(L.v,L.v.lens(L.refresh));const{changed:x,regrouped:f}=ut(B);for(const L of w)bo(L.v,L.refresh,L.repaint||f.has(L.v),B.get(L.v),L.kept,L.lightOnly&&!x.has(L.v)&&!f.has(L.v));for(const L of x)L.visible&&!w.some(N=>N.v===L)&&bo(L,!1,f.has(L),B.get(L))}if(xt&&(s=!0),xt=!1,s)for(const B of ve)B.busy=!0;if(ve.length=0,Et=s,s)Y();else{Yt||(Ut=0);let B=!1;for(const[x,f]of le)f.busy&&(f.busy=!1,f.due=!0,f.at=0,x.repaint=!0,B=!0);B&&Y()}(_e.size||D)&&Y()},Y=()=>{!Yt&&!Bt&&(Yt=requestAnimationFrame(Oo))},qt=()=>{for(const t of it)t.dirty=!0;Y()},wt=120,be={at:0,timer:0,boxes:new Set,beside:new Set},yo=()=>{const t=wt-(performance.now()-be.at);if(t>1){be.timer=window.setTimeout(yo,t);return}be.timer=0,be.boxes.clear();let a=!1;for(const r of be.beside)it.has(r)&&(r.around="changed",a=!0);be.beside.clear(),a&&Y()};window.addEventListener("scroll",t=>{const a=t.target instanceof Element?t.target:null;if(!(!a||!le.size)){if(!be.boxes.has(a)){be.boxes.add(a);let r;for(const[i,n]of le){if(!i.visible||!n.w||be.beside.has(i)||a.contains(i.canvas))continue;r??(r=a.getBoundingClientRect());const h=i.canvas.getBoundingClientRect();r.right>h.left-n.reach&&r.left<h.right+n.reach&&r.bottom>h.top-n.reach&&r.top<h.bottom+n.reach&&(be.beside.add(i),i.around="moving")}}be.at=t.timeStamp,be.timer||(be.timer=window.setTimeout(yo,wt))}},{passive:!0,capture:!0}),window.addEventListener("pointermove",t=>{t.pointerType==="mouse"&&(pe.x=t.clientX,pe.y=t.clientY,pe.active=!0,pe.moved=!0,Y())},{passive:!0}),document.documentElement.addEventListener("pointerleave",()=>{pe.active=!1,pe.moved=!0,Y()}),window.addEventListener("pointerdown",t=>{var h;if(t.button!==0||eo.matches||!(t.target instanceof Node)||ha.has(t))return;let a=null,r=null;for(const s of it){const w=qe(s);if(!(s.pull!==!0||!w||!w.contains(t.target)||w.matches(':disabled, [data-disabled], [aria-disabled="true"]'))){if((h=ht.get(s))!=null&&h.by)return;(!r||r.contains(w))&&(a=s,r=w)}}if(!a||!r)return;const i=No(a);if(!i.moved){const s=getComputedStyle(r).translate;i.own=!s||s==="none"?null:s.split(" ")}const n=Ze(r,i);i.by={id:t.pointerId,x:t.clientX,y:t.clientY,nowX:t.clientX,nowY:t.clientY,cx:n.x,cy:n.y,lastX:n.x,lastY:n.y,size:Math.max(r.offsetWidth,r.offsetHeight)},i.driftX=i.driftY=0,a.held=!0,Y()},{passive:!0,capture:!0}),window.addEventListener("pointermove",t=>{var a;for(const r of ht.values())((a=r.by)==null?void 0:a.id)===t.pointerId&&(r.by.nowX=t.clientX,r.by.nowY=t.clientY,Y())},{passive:!0,capture:!0});const Io=t=>{var a;for(const[r,i]of ht)((a=i.by)==null?void 0:a.id)===t.pointerId&&(Po(r,i),Y())};window.addEventListener("pointerup",Io,{passive:!0,capture:!0}),window.addEventListener("pointercancel",Io,{passive:!0,capture:!0});const lo=()=>{pe.moved=!0,Y()};window.addEventListener("pointermove",t=>{t.pointerId===Be.id&&(Be.x=t.clientX,Be.y=t.clientY,Be.over=t.target,lo())},{passive:!0,capture:!0}),window.addEventListener("pointerdown",t=>{t.button!==0||ha.has(t)||(Be.x=t.clientX,Be.y=t.clientY,Be.over=t.target,Be.id=t.pointerId,lo())},{passive:!0,capture:!0});const jt=t=>{if(t.pointerId===Be.id){Be.id=-1;for(const a of Ae.values())a.press=!1;lo()}};window.addEventListener("pointerup",jt,{passive:!0,capture:!0}),window.addEventListener("pointercancel",jt,{passive:!0,capture:!0}),window.addEventListener("pointerdown",t=>{if(t.button!==0||ha.has(t)||!(t.target instanceof Node))return;const a=t.target instanceof Element?t.target.closest(Te):null,r=a&&!a.matches('[data-disabled], [aria-disabled="true"]')?a:null;let i=null,n=null;for(const s of it){const w=qe(s);!w||w.matches(':disabled, [data-disabled], [aria-disabled="true"]')||(s.button===!0?!(s.pressArea??w).contains(t.target):!r||s.choices===!1||!s.visible||!w.contains(r))||(!n||n.contains(w))&&(i=s,n=w)}const h=i&&so(i,t.clientX,t.clientY,i.button===!0?void 0:r??void 0);h&&(h.by=t.pointerId)},{passive:!0,capture:!0});const Vt=t=>{for(const a of dt.values())a.by===t.pointerId&&(a.by=-1,Y())};window.addEventListener("pointerup",Vt,{passive:!0,capture:!0}),window.addEventListener("pointercancel",Vt,{passive:!0,capture:!0});const Uo=t=>{if(t.key!==" "&&t.key!=="Enter")return;const a=t.type==="keydown";if(a&&t.repeat)return;if(!a){for(const w of dt.values())w.key=!1;return Y()}const r=document.activeElement;if(!r)return;const i=r.closest(Te),n=i&&!i.matches('[data-disabled], [aria-disabled="true"]')?i:null;let h=null,s=null;for(const w of it){const R=qe(w);if(!(!R||R.matches(':disabled, [data-disabled], [aria-disabled="true"]')))if(w.button===!0){if(!r.contains(w.canvas))continue;const D=so(w);D&&(D.key=!0)}else n&&w.choices!==!1&&w.visible&&R.contains(n)&&(!s||s.contains(R))&&(h=w,s=R)}if(h&&n){const w=n.getBoundingClientRect(),R=so(h,w.left+w.width/2,w.top+w.height/2,n);R&&(R.key=!0)}Y()};window.addEventListener("keydown",Uo,!0),window.addEventListener("keyup",Uo,!0),window.addEventListener("focusout",()=>{for(const t of dt.values())t.key=!1;Y()},!0);const Mo=t=>{if(t.key!==" "&&t.key!=="Enter")return;const a=t.type==="keydown";if(a&&t.repeat)return;const r=document.activeElement;for(const[i,n]of Ae){const h=a&&!n.free&&!!r&&r.contains(i.canvas);h&&!n.key&&!n.press&&(n.x=n.bodyX,n.y=0),n.key=h}Y()};return window.addEventListener("keydown",Mo,!0),window.addEventListener("keyup",Mo,!0),window.addEventListener("focusout",()=>{for(const t of Ae.values())t.key=!1;Y()},!0),new MutationObserver(qt).observe(document.documentElement,{attributes:!0,attributeFilter:["class","data-theme","style"]}),new MutationObserver(qt).observe(document.body,{attributes:!0,attributeFilter:["data-theme"],subtree:!0}),window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change",qt),window.addEventListener("resize",qt,{passive:!0}),o.addEventListener("webglcontextlost",()=>{Bt=!0;for(const t of it)t.lost(),t.ctx.clearRect(0,0,t.canvas.width,t.canvas.height);for(const[t,a]of ht){const r=qe(t);t.held=!1,r&&a.moved&&(r.style.translate=""),r&&a.scaled&&(r.style.scale="")}ht.clear(),vo(),na=void 0}),{add:t=>{it.add(t),Lt=!0,Y()},remove:t=>{it.delete(t),Ae.delete(t),dt.delete(t),t.button===!0&&(Lt=!0,Y()),De.delete(t),Ot.delete(t),t.near=void 0;const a=ht.get(t);if(a){ht.delete(t),t.held=!1;const n=qe(t);n&&a.moved&&(n.style.translate=""),n&&a.scaled&&(n.style.scale="")}const r=le.get(t);r&&(le.delete(t),_e.delete(t),clearTimeout(r.timer),e.deleteTexture(r.pic.tex),e.deleteTexture(r.was.tex),e.deleteTexture(r.next.tex));const i=se.get(t);i&&(se.delete(t),e.deleteTexture(i.back.tex),e.deleteTexture(i.front.tex))},wake:Y,light:(t,a)=>{t.button===!0||a!=null&&a.press?so(t,void 0,void 0,void 0,a==null?void 0:a.on,(a==null?void 0:a.press)===!0&&t.button!==!0,a==null?void 0:a.brief):so(t,void 0,void 0,(a==null?void 0:a.on)??qe(t)??void 0,void 0,!1,a==null?void 0:a.brief)},lit:t=>{var a,r;return(((a=dt.get(t))==null?void 0:a.glow.x)??0)>.004||(((r=Ae.get(t))==null?void 0:r.glow.x)??0)>.004},drive:t=>(Ht.add(t),Bt?vo():Y(),()=>void Ht.delete(t)),resolveColor:ao}}let na;function Cs(){return typeof window>"u"?null:(na===void 0&&(na=Bs()),na)}const Ga=1.08,Ls=1.04,Ha=.08,As=6,Fs=.25,Ya=new WeakMap,qa=.16,ja=.15,aa={x:24,y:20},Ho={amount:.5,in:30,out:5,even:4,back:12},ra={after:120,apart:50};let Va=0,as=0;function Ns(o,e){const l=()=>{const u=Math.max(Va,as+ra.after)-performance.now();if(u>0)return o(window.setTimeout(l,u));Va=performance.now()+ra.apart,o(0),e()};o(window.setTimeout(l,ra.after))}const ua=24,da=128,Ps=`
${ys}
/* Layered, so a utility class on the host (absolute, fixed) still wins over relative. */
@layer components{:where([data-glass-host]){position:relative;isolation:isolate}}
/* Unlayered on purpose: once the glass draws, it must beat the host's own fill utilities. */
/* No grey flash on a tap: the glass answers the press itself. */
[data-glass-host],[data-glass-anchor]{-webkit-tap-highlight-color:transparent}
[data-glass-host][data-glass-ready]{background:transparent!important;border-color:transparent!important;box-shadow:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
@keyframes glass-marquee{to{transform:translateX(-50%)}}
[data-glass-marquee]{animation:glass-marquee var(--glass-marquee-duration,5s) linear infinite}
/* Swapped labels and icons rise from a soft blur; a check draws itself in. */
@keyframes glass-in{from{opacity:0;filter:blur(3px);transform:translateY(4px)}}
[data-glass-in]{animation:glass-in var(--glass-swap-time,.38s) var(--glass-swap-ease,cubic-bezier(.2,.8,.2,1)) both}
/* What a button says changes letter by letter, each letter out of a blur and the dark (GlassSwap). */
@keyframes glass-letter{from{opacity:0;filter:blur(10px) brightness(0)}}
[data-glass-letter]{animation:glass-letter var(--glass-letter-time,.4s) var(--glass-letter-ease,ease-out) both;animation-delay:calc(var(--glass-c,0) * .01s)}
@keyframes glass-draw{from{stroke-dashoffset:25}}
[data-glass-draw]{stroke-dasharray:25;animation:glass-draw .42s cubic-bezier(.65,0,.35,1) .12s both}
@keyframes glass-spin{to{transform:rotate(1turn)}}
[data-glass-spin]{animation:glass-spin .8s linear infinite}
[data-glass-ready] [data-glass-fallback]{visibility:hidden}
/* A hidden fallback stops moving too. Its marquee ran on unseen, on the main thread, and made the browser work out the page's layers again on every frame of anything else on the page. */
[data-glass-ready] [data-glass-fallback] [data-glass-marquee]{animation:none}
/* Reduced motion keeps what is not movement: a swap fades, a spinner breathes instead of turning. */
@keyframes glass-fade{from{opacity:0}}
@keyframes glass-breathe{50%{opacity:.35}}
@media (prefers-reduced-motion:reduce){[data-glass-marquee],[data-glass-draw]{animation:none}[data-glass-in],[data-glass-letter]{animation:glass-fade .15s ease-out both}[data-glass-spin]{animation:glass-breathe 1.6s ease-in-out infinite}}
`;function ma(o,e){if(Object.is(o,e))return!0;if(Array.isArray(o)&&Array.isArray(e))return o.length===e.length&&o.every((c,d)=>ma(c,e[d]));if(!Ke.isValidElement(o)||!Ke.isValidElement(e)||o.type!==e.type||o.key!==e.key)return!1;const l=o.props,u=e.props;for(const c of new Set([...Object.keys(l),...Object.keys(u)])){const d=l[c],y=u[c];if(c==="children"){if(!ma(d,y))return!1}else if((c==="icon"||(d===null||typeof d!="object")&&typeof d!="function"||(y===null||typeof y!="object")&&typeof y!="function")&&!Object.is(d,y)&&!(typeof d=="function"&&typeof y=="function"))return!1}return!0}function Ds({children:o}){const[e,l]=Ke.useState({look:o,turn:0}),u=Array.isArray(o);if(!u&&!ma(e.look,o)&&l({look:o,turn:e.turn+1}),u)return Dt(sa,{children:o.map((c,d)=>Dt(Ds,{children:c},d))});if(e.turn===0||o===null||o===void 0||typeof o=="boolean")return Dt(sa,{children:o});if(typeof o=="string"||typeof o=="number"){const c=String(o);return Ka(sa,{children:[Dt("span",{"aria-hidden":!0,children:Array.from(c,(d,y)=>Dt("span",{"data-glass-letter":"",style:{"--glass-c":y},children:d},y))},e.turn),Dt("span",{className:"sr-only",children:c})]})}return Dt("span",{"data-glass-in":"",style:{display:"inline-flex"},children:o},e.turn)}function zs(){return Dt("style",{href:"liquid-glass",precedence:"default",children:Ps})}function Us({material:o="clear",droplet:e="none",tint:l=.6,blur:u=0,backdrop:c,live:d=!1,slack:y=0,except:M,trigger:A,disabled:E=!1,swell:m=!0,pulse:b,pulseHold:C,pull:P=!0,restHeight:_,optics:Z}){const fe=Ke.useRef(null),ue=Ke.useRef(e);ue.current=e;const k=Math.max(0,typeof y=="number"?y:y.x??0),I=Math.max(0,typeof y=="number"?y:y.y??0),Se=typeof y=="object"&&!!y.fixedWidth,p=Ke.useRef({tint:l,blur:u,optics:Z,restHeight:_});p.current={tint:l,blur:u,optics:Z,restHeight:_};const se=Ke.useRef(null);Ke.useEffect(()=>{var F;return(F=se.current)==null?void 0:F.call(se)},[e,l,u,Z,_]);const ie=Ke.useRef(null),ve=Ke.useRef(C);ve.current=C;const le=Ke.useRef(null),ye=Ke.useRef(e);Ke.useEffect(()=>{var T;const F=ye.current;ye.current=e,F!==e&&F!=="none"&&e!=="none"&&((T=le.current)==null||T.call(le))},[e]);const _e=Ke.useRef(b);return Ke.useEffect(()=>{var F;Object.is(_e.current,b)||(_e.current=b,(F=ie.current)==null||F.call(ie))},[b]),Ke.useEffect(()=>{const F=fe.current,T=F==null?void 0:F.parentElement,Ne=F==null?void 0:F.getContext("2d"),H=E?null:Cs();if(!F||!T||!Ne||!H)return;const Ee=o==="clear";let $=0,G=0,We=!1,me=null,Gt=null,st=[1,1,1],nt=[[1,1,1],[1,1,1]],ze=null,Et=1,rt=null,Tt=!1,Oe=1,kt=!1,mt=!1,pt=!1,de=!1,mo=!1;const S={canvas:document.createElement("canvas"),ctx:null,key:"",at:0,stale:!0,fill:"",size:"",lx:0,ly:0,sx:0,sy:0,pinned:[],painted:[],pins:[],rigid:!1,ex:0,ey:0,a:1,d:1,e:0,f:0,box:{left:0,top:0,right:0,bottom:0},read:"",scrolled:!1,timer:0,near:void 0},Zt={x:0,v:0},Pe={x:0,v:0},Qe={x:0,v:0},Rt={x:1,v:0},v={x:0,v:0};let we=[];const Co=[],Vo=(K,et,Ie,Ce)=>{const Ge=`${et.toFixed(1)}|${Ie.toFixed(3)}|${Ce.toFixed(3)}`;if(Co[K]===Ge)return;Co[K]=Ge;const tt=we[K].el.style;tt.setProperty("--glass-drop-x",`${et.toFixed(1)}px`),tt.setProperty("--glass-drop-size",Ie.toFixed(3)),tt.setProperty("--glass-drop-out",Ce.toFixed(3))};let it=0,eo=0,Bt=0,to=0;const gt=[];let oo=0,Ct=0,ao=0,pe=!1;const Be=()=>{pe=!1,de?(Pe.v+=aa.x,Qe.v+=aa.y):ao=qa};let Ae=0,xt=0,qe="",Lo="",Ao="";const Ko=K=>{qe!==K&&(qe=K,K?T.style.setProperty("--glass-bend",K):T.style.removeProperty("--glass-bend"))},Fo=()=>1+2*As/Math.max($,1),Te={canvas:F,ctx:Ne,dirty:!0,visible:!1,button:m,pull:P&&m,grow:1,step:(K,et)=>{if(et){Zt.x=Pe.x=Qe.x=Zt.v=Pe.v=Qe.v=0,v.x=We&&ue.current==="apart"?1:0,v.v=0;for(const ke of gt)ke.x=v.x,ke.v=0;return oo=v.x?0:1,xt=de?1:0,Ct=ao=Ae=0,pe=!1,Ko(""),Rt.x=1,Te.grow=1,Oe!==1&&(Te.dirty=!0),Oe=1,!1}const Ie=Ct>0;Ct=Math.max(0,Ct-K);const Ce=ao>0;ao=Math.max(0,ao-K);const Ge=de||Ie||Ce?1:0,tt=pt||m&&Te.held===!0||Ie,De=tt?Math.min(Ga,Fo()):Ge?Math.min(Ls,Fo()):1,Ot=St(Zt,tt?1:0,Nt.press,K),Lt=St(Pe,Ge,Nt.hoverX,K),po=St(Qe,Ge,Nt.hoverY,K),go=St(Rt,De,Nt.press,K),je=ue.current==="apart"&&Te.visible&&!pt,ut=we.length>0;let It=We?St(v,je?1:0,ut?je?Nt.budBody:Nt.budIn:je?Nt.dropletOut:Nt.dropletIn,K):!1;to=ut&&je?to+K:0;for(let ke=0;ke<we.length;ke++){const lt=je&&to>=Pt.wait+(ke?Pt.lead+(ke-1)*Pt.stagger:0);(St(gt[ke]??(gt[ke]={x:0,v:0}),lt?1:0,lt?Nt.budOut:Nt.budIn,K)||je&&!lt)&&(It=!0)}oo=X(oo+(je?-1:1)*K*12),pe&&(je||v.x<ja)&&Be(),Ae=X(Ae+((Ie?1:0)-Ae)*Math.min(1,K*(Ie?Ho.in:Ho.out))),!Ie&&Ae<.004&&(Ae=0),xt=X(xt+(Ge-xt)*Math.min(1,K*(Ge>xt?Ho.even:Ho.back)));const xo=Ae*Ho.amount*2*Ha;Ko(Ae?`${(1+xo*(Pe.x-xt)*G/Math.max($,1)).toFixed(4)} ${(1+xo*(Qe.x-xt)).toFixed(4)}`:""),Te.grow=Rt.x;const wo=1-Oe>.004;return Oe=wo?Oe+(1-Oe)*Math.min(1,K*14):1,Ot||Lt||po||go||It||Ie||Ce||pe||Ae>0||wo||Ee&&d&&Te.visible},lens:K=>{var D,U,B,x;if(K){$=T.offsetWidth,G=T.offsetHeight;const f=getComputedStyle(T),L=O=>O.endsWith("%")?Math.min($,G)*parseFloat(O)/100:parseFloat(O)||0,N=L(f.borderTopLeftRadius);me=N>=Math.min($,G)/2-.5?null:N;const te=[N,L(f.borderTopRightRadius),L(f.borderBottomRightRadius),L(f.borderBottomLeftRadius)];Gt=me!==null&&te.some(O=>Math.abs(O-N)>.01)?te:null;const ee=We,j=ue.current==="none"?[]:[...T.children].filter(O=>O.hasAttribute("data-glass-drop"));We=j.length>0;const re=j.length===1?j[0].dataset.glassDrop:"",J=re==="above"||re==="beside";we=j.length>1||J?j.map(O=>({x:O.offsetLeft+T.clientLeft+O.offsetWidth/2-$/2,y:O.offsetTop+T.clientTop+O.offsetHeight/2-G/2,r:O.offsetWidth/2,el:O})).sort((O,z)=>O.x-z.x).slice(0,4):[],Co.length=0,it=we.length>1?Math.max(0,$/2-(we[0].x-we[0].r-Math.max(0,we[1].x-we[1].r-we[0].x-we[0].r))):0,eo=re==="above"?Math.max(0,-G/2-(we[0].y-we[0].r)):0,Bt=re!=="beside"?0:we[0].x<0?-Math.max(0,-$/2-(we[0].x-we[0].r)):Math.max(0,we[0].x+we[0].r-$/2),We!==ee&&H.wake();const xe=H.resolveColor(Es(T.parentElement));if(st=[xe[0],xe[1],xe[2]],Ee){const O=p.current.optics,z=.2126*st[0]+.7152*st[1]+.0722*st[2],Me=(O==null?void 0:O.tintColor)||getComputedStyle(T).getPropertyValue("--glass-tint").trim()||(z>.5?"":((D=O==null?void 0:O.dark)==null?void 0:D.tintColor)??""),ce=Me?H.resolveColor(Me):null,Ue=ce?[ce[0],ce[1],ce[2]]:z>.5?[1,1,1]:[0,0,0],He=.2126*Ue[0]+.7152*Ue[1]+.0722*Ue[2]>.5?"light":"dark";T.dataset.glassTone!==He&&(T.dataset.glassTone=He),Tt=He==="dark",nt=[Ue,Ue];const V=Tt?{...O,...O==null?void 0:O.dark}:O,q=V!=null&&V.borderColor&&(V.borderAlpha??0)>0?H.resolveColor(V.borderColor):null;ze=q?[[q[0],q[1],q[2]],[q[0],q[1],q[2]]]:null,Et=q?X(((V==null?void 0:V.borderAlpha)??0)*q[3]):1;const Xe=((V==null?void 0:V.outlineAlpha)??0)>0?H.resolveColor((V==null?void 0:V.outlineColor)||"#000000"):null;rt=Xe?{color:[Xe[0],Xe[1],Xe[2]],alpha:X(((V==null?void 0:V.outlineAlpha)??0)*Xe[3])}:null,Oe=1,mt=!0}else{const O="glassReady"in T.dataset,z=T.style.transition;T.style.transition="none",O&&delete T.dataset.glassReady;const Me=getComputedStyle(T),ce=H.resolveColor(Me.backgroundColor),Ue=Me.borderTopStyle==="solid"&&parseFloat(Me.borderTopWidth)||0,He=H.resolveColor(Me.borderTopColor),V=Me.backgroundImage!=="none"||Me.borderTopStyle!=="solid"&&Me.borderTopStyle!=="none";O&&(T.dataset.glassReady="",getComputedStyle(T).backgroundColor),T.style.transition=z;const q=Ro(st,[ce[0],ce[1],ce[2]],ce[3]),Xe=Ue>0&&He[3]>.02?Ro(q,[He[0],He[1],He[2]],He[3]):null;kt=V||ce[3]<.02&&!Xe;const Re=mt?Ro(nt[0],nt[1],Oe):q,bt=mt&&ze?Ro(ze[0],ze[1],Oe):Xe??q,ft=mt&&(Re.some((At,Xt)=>Math.abs(At-q[Xt])>.004)||!!ze!=!!Xe);nt=[Re,q],ze=Xe?[bt,Xe]:null,Oe=ft?0:1,mt=!0,ft&&H.wake()}}if($<2||G<2)return null;if(kt)return mo&&(mo=!1,delete T.dataset.glassReady),null;const et=X(Zt.x,-.12,1.15),Ie=Math.max(.5,Rt.x),Ce=Je(1,Math.min(Ga,Fo()),et)/Ie,Ge=G*Ha/Ie,tt=we.length>0,De=We?X(v.x,0,tt?1.2:1.06):0,Ot=tt?it*De:G*(1+Fs)*De,Lt=eo*(1-De),po=Math.abs(Bt)*(1-De),go=Math.sign(Bt),je=Math.max(1,p.current.restHeight??G),ut=G/2*Ce+Ge*Qe.x,It=($/2-G/2)*Ce+Ge*Je(Pe.x-Qe.x,Pe.x*.5,zt(0,.15,De)),xo=tt?Math.ceil((we[we.length-1].x-($/2-it))*Pt.overshoot)+2:0,wo=Math.max($/2*Ce+Ge*Pe.x,!tt&&De>.001?It+ut:0),ke=((U=Te.pulled)==null?void 0:U.sx)??1,lt=((B=Te.pulled)==null?void 0:B.sy)??1,bo=ke===1&&lt===1?0:Math.max($,G)<=Le.smallUntil?Le.smallStretchMax:Le.stretchMax,Ht=m?Math.ceil(os(G)/4)+3:0,ne=p.current.optics,ro=((ne==null?void 0:ne.shadow)??1)>0,io=(m?34:34*.6)*Math.max(.05,(ne==null?void 0:ne.shadowSoftness)??1)*1.5,Zo=((m?22:22*.5)*Math.max(0,(ne==null?void 0:ne.shadowOffset)??1)*1.6+io)/Yo,vo=ro&&((ne==null?void 0:ne.shadowSoftness)??1)>1?Math.ceil(je*io/Yo)+8:0,Yt=(ne==null?void 0:ne.bendMode)!=="bezel"?0:ne.bendDepth===void 0?Math.min(.3*Math.min($,G),36):X(ne.bendDepth)*Math.min($,G)/2,Ut=Yt>0?{depth:Yt,bend:((ne==null?void 0:ne.refraction)??2)*.5*Yt,zoom:ne==null?void 0:ne.zoom,split:.2*Math.max(0,(ne==null?void 0:ne.dispersion)??.6),shine:ne==null?void 0:ne.rimShine}:void 0,Oo=Ut&&Ut.bend<0?Math.ceil(-Ut.bend)+2:0,Y=Math.max(8,Math.ceil(wo*(1+bo)-$/2+2),Ht,xo,vo,Oo,Bt?Math.ceil(Math.abs(Bt))+10:0),qt=Math.max(10,Math.ceil(ut*(1+bo)-G/2+2),Ht,Math.ceil(vo/3),Oo,eo?Math.ceil(eo)+10:0),wt=Math.max(ro?Math.round(je*Math.max(.8,Zo+.08)+4)+(vo?8:0):qt,Oo),be=qt+(k>0||I>0?(ua-(Math.ceil(G)+qt+wt)%ua)%ua:0),yo=k>0&&!Se?(da-(Math.ceil($)+2*Y)%da)%da:0,Io=`${Y+$/2}px ${be+G/2}px`,lo=ke===1&&lt===1?"":`${(1/ke).toFixed(6)} ${(1/lt).toFixed(6)}`;(lo!==Lo||lo&&Io!==Ao)&&(F.style.transformOrigin=Ao=Io,F.style.scale=Lo=lo);const jt=T.getBoundingClientRect(),Vt=X(Zt.x),Uo=je/Yo,Mo=Je(Yo*.42,62,Vt),t=me===null?999:me*(ut/(G/2)),a=Gt?Gt.map(f=>f*(ut/(G/2))):void 0,{tint:r,blur:i,optics:n}=p.current,h=Math.max(X((n==null?void 0:n.light)??1,0,3),1e-4),s=G*.34*lt*zt(0,.15,De)*(1-zt(.8,1,De)),w=Math.hypot(ut*lt,Ot*Ce*ke/2)-ut*lt,R=tt?we.flatMap((f,L)=>{var re;const N=Math.min(((re=gt[L])==null?void 0:re.x)??0,1+Pt.overshoot),te=Je(Pt.seed,1,zt(0,Math.min(1,Pt.grown+L*Pt.grownStep),N)),ee=Je(Je(we[0].x,f.x,X(Pt.from)),f.x,N);if(Vo(L,ee-f.x,te,X(N)),N<=.001)return[];const j=je*Pt.softness*zt(0,.15,N)*(1-zt(.8,1,N));return[{x:ee,y:f.y+Lt/2,r:f.r*te,k:j*(1-.6*oo)}]}):void 0;return{left:-Y-T.clientLeft,top:-be-T.clientTop,width:$+2*Y+yo,height:G+be+wt,unit:Uo,cx:Y+$/2,cy:be+G/2-Lt/2,hx:(($/2-Ot/2)*Ce+Ge*Pe.x)*ke+po/2,hy:ut*lt+Lt/2,radius:t,corners:a,bodyX:-Ot/2*Ce*ke+go*po/2,droplets:R,droplet:!tt&&De>.001?{x:It*ke,r:ut*lt,k:Je(s,Math.min(s,4*w),oo)}:void 0,bevel:(me===null?Mo:Math.min(Mo,t/Uo*1.2))*Math.max(.05,(n==null?void 0:n.bevel)??1),band:me===null||We?void 0:Mo*.35*Math.max(.05,(n==null?void 0:n.bendDepth)??1),shadow:.12*Je(.55,1,Vt)*Math.max(0,(n==null?void 0:n.shadow)??1)/h,shadowSoftness:34*Je(.6,1,Vt)*Math.max(.05,(n==null?void 0:n.shadowSoftness)??1),shadowOffset:22*Je(.5,1,Vt)*Math.max(0,(n==null?void 0:n.shadowOffset)??1),shadowFlush:n==null?void 0:n.shadowFlush,strength:h,tune:n&&{rim:n.rim,rimWidth:n.rimWidth,fresnel:n.fresnel,inner:n.inner,reflection:n.reflection,caustic:n.caustic,mirror:n.mirror,bendCurve:n.bendCurve,bendDepth:n.bendDepth,saturation:n.saturation,frostEdge:n.frostEdge},color:Ro(nt[0],nt[1],Oe),border:ze?Ro(ze[0],ze[1],Oe):void 0,borderAlpha:Ee?Et:void 0,borderWidth:Ee?n==null?void 0:n.borderWidth:void 0,outline:Ee&&rt?{...rt,width:Math.max(0,(n==null?void 0:n.outlineWidth)??1)}:void 0,surface:st,edgeClear:.2,cursorLight:(n==null?void 0:n.cursorLight)??!0,pointerLight:!0,reflection:Ee?{height:je,live:d,paint:(f,L)=>{const N=T.getBoundingClientRect(),te={left:N.left+(N.width-$)/2-Y,top:N.top+(N.height-G)/2-be,width:$+2*Y+yo,height:G+be+wt};bs(f,(c?T.closest(c):null)??document.body,te,L,{skip:ee=>ee===T||ee.hasAttribute("data-glass-skip")||!!M&&ee.matches(M),onStale:$e})}}:void 0,refraction:Ee?{paint:f=>{f.translate(Y,be);const L=Ms(st),N=L!==S.fill;S.fill=L,f.fillStyle=L,f.fillRect(-Y,-be,$+2*Y+yo,G+be+wt);const te=(c?T.closest(c):null)??document.body,ee=T.getBoundingClientRect(),j=ee.left+(ee.width-$)/2,re=ee.top+(ee.height-G)/2,J=f.canvas,xe=`${J.width}:${J.height}:${Math.round(j*2)}:${Math.round(re*2)}:${Math.round(scrollX)}:${Math.round(scrollY)}`,O=performance.now();S.ctx||(S.ctx=S.canvas.getContext("2d"));const z={left:j-Y,top:re-be,right:j+$+Y,bottom:re+G+wt},Me=j-S.lx+scrollX-S.sx,ce=re-S.ly+scrollY-S.sy,Ue=S.pinned.filter(ge=>{const ot=ge.getBoundingClientRect();return ot.width>0&&ot.height>0&&ot.right>z.left&&ot.left<z.right&&ot.bottom>z.top&&ot.top<z.bottom}),He=scrollX===S.sx&&scrollY===S.sy?Ue.every(ge=>S.painted.includes(ge)):S.rigid&&!Ue.length&&!S.pins.some(ge=>ge.right>Me-Y&&ge.left<Me+$+Y&&ge.bottom>ce-be&&ge.top<ce+G+wt),V=!d&&He&&S.size===`${J.width}:${J.height}`&&Math.abs(Me)<.05&&Math.abs(ce)<.05,q=f.getTransform(),Xe=xe!==S.key,Re=!d&&S.ex+S.ey>0&&He&&q.a===S.a&&q.d===S.d&&Me-Y>S.box.left-.05&&ce-be>S.box.top-.05&&Me+$+Y<S.box.right+.05&&ce+G+wt<S.box.bottom+.05,bt=S.scrolled;S.scrolled=!1,S.near!==Te.near&&(S.near=Te.near,S.stale=!0);const ft=O-S.at>(d?12:120),At=V&&bt,Xt=!!S.ctx&&(S.stale||(Re?N:Xe&&!V||ft&&!At));if(clearTimeout(S.timer),S.timer=0,S.ctx&&Xt){S.stale=!1,S.key=xe,S.at=O,S.size=`${J.width}:${J.height}`,S.lx=j,S.ly=re,S.sx=scrollX,S.sy=scrollY;const ge=d?0:k,ot=d?0:I,Eo=Math.round(ge*q.a),Kt=Math.round(ot*q.d);S.ex=Eo,S.ey=Kt,S.a=q.a,S.d=q.d,S.e=q.e,S.f=q.f,S.box={left:-Y-ge,top:-be-ot,right:$+Y+ge,bottom:G+wt+ot};const _o={left:z.left-ge,top:z.top-ot,right:z.right+ge,bottom:z.bottom+ot};(S.canvas.width!==J.width+2*Eo||S.canvas.height!==J.height+2*Kt)&&(S.canvas.width=J.width+2*Eo,S.canvas.height=J.height+2*Kt);const co=S.ctx;co.setTransform(1,0,0,1,0,0),co.clearRect(0,0,S.canvas.width,S.canvas.height),co.setTransform(q.a,q.b,q.c,q.d,q.e+Eo,q.f+Kt);const ho={pinned:[],touched:!1,loose:!1};ts(co,te,{origin:{left:j,top:re},region:_o,pinnedIn:z,skip:ae=>{var Q;return ae===T||ae.hasAttribute("data-glass-skip")||!!((Q=Te.near)!=null&&Q.includes(ae))||!!M&&ae.matches(M)},onStale:()=>{S.stale=!0,Te.dirty=!0,H.wake()},found:ho}),S.pinned=ho.pinned,S.rigid=!ho.loose,S.painted=[],S.pins=[];for(const ae of ho.touched?ho.pinned:[]){const Q=ae.getBoundingClientRect();Q.width>0&&Q.height>0&&Q.right>z.left&&Q.left<z.right&&Q.bottom>z.top&&Q.top<z.bottom&&(S.painted.push(ae),S.pins.push({left:Q.left-j,top:Q.top-re,right:Q.right-j,bottom:Q.bottom-re}))}}f.save(),f.setTransform(1,0,0,1,0,0);const vt=Re&&!Xt,Xo=vt?-Math.round(S.ex+S.a*Me+S.e-q.e):-S.ex,W=vt?-Math.round(S.ey+S.d*ce+S.f-q.f):-S.ey;f.drawImage(S.canvas,Xo,W),f.restore(),(vt?!V||!bt&&O-S.at>ra.after:At&&ft&&!Xt)&&Ns(ge=>S.timer=ge,()=>{S.stale=!0,Te.repaint=!0,H.wake()});const he=`${J.width}:${J.height}:${Xo}:${W}`,So=he!==S.read;return S.read=he,vt&&So&&(as=O),Xt||N||So},refract:Je(44,37,Vt)*Math.max(0,(n==null?void 0:n.refraction)??1),magnify:Math.max(0,(n==null?void 0:n.magnify)??0),dispersion:Math.max(0,(n==null?void 0:n.dispersion)??.12),blurCenter:Math.max(0,(n==null?void 0:n.clearBlur)??.35),blurEdge:Math.max(0,(n==null?void 0:n.clearBlurEdge)??2.2),frost:X(Tt?((x=n==null?void 0:n.dark)==null?void 0:x.tint)??r:r),blur:i,blurMix:n==null?void 0:n.frostMix,radial:(n==null?void 0:n.bendMode)==="radial"?.065*Math.max(0,(n==null?void 0:n.refraction)??1):void 0,bezel:Ut}:void 0,screenX:jt.left+jt.width/2,screenY:jt.top+jt.height/2,scale:jt.width/Math.max($*ke,.001)}},drawn:()=>{mo||(mo=!0,T.dataset.glassReady="")},lost:()=>{delete T.dataset.glassReady,Te.grow=1}},dt=()=>T.matches(":disabled, [aria-disabled='true']"),$e=()=>{Te.dirty=!0,H.wake()};se.current=$e,le.current=()=>{!m||T.matches(":disabled")||(We&&ue.current==="merged"&&v.x>=ja?pe=!0:Be(),$e())},ie.current=()=>{!m||T.matches(":disabled")||(de&&(Pe.v+=aa.x,Qe.v+=aa.y),Ct=Math.max(0,ve.current??qa),H.light(Te),$e())},Ya.set(T,()=>{H.light(Te),$e()});const so=()=>Ya.delete(T),Jo=()=>{!m||dt()||(pt=!0,H.wake())},no=()=>{pt=!1,H.wake()},ht=K=>{!m||K.pointerType!=="mouse"||dt()||(de=!0,$e())},No=()=>{pt=!1,de=!1,$e()},Ze=(A?T.closest(A):null)??T;Ze!==T&&(Te.pressArea=Ze),Ze.addEventListener("pointerdown",Jo),Ze.addEventListener("pointerup",no),Ze.addEventListener("pointercancel",no),Ze.addEventListener("pointerenter",ht),Ze.addEventListener("pointerleave",No);const Po=new IntersectionObserver(([K])=>{Te.visible=K.isIntersecting,$e()});Po.observe(T);const Qo=new ResizeObserver($e);Qo.observe(T),T.addEventListener("glass-measure",$e);const Do=new MutationObserver($e);Do.observe(T,{childList:!0,attributes:!0,attributeFilter:["class","disabled","aria-pressed","aria-checked","aria-selected","aria-expanded","data-state"]});const zo=K=>{const et=K.target instanceof Element?K.target:null;if(!et)S.scrolled=!0;else if(et.contains(T))S.stale=!0;else{const Ie=et.getBoundingClientRect(),Ce=F.getBoundingClientRect();if(!(Ie.right>Ce.left&&Ie.left<Ce.right&&Ie.bottom>Ce.top&&Ie.top<Ce.bottom))return}Te.repaint=!0,H.wake()};return Ee&&addEventListener("scroll",zo,{passive:!0,capture:!0}),H.add(Te),()=>{H.remove(Te),clearTimeout(S.timer),Ne.clearRect(0,0,F.width,F.height),Po.disconnect(),Qo.disconnect(),T.removeEventListener("glass-measure",$e),Do.disconnect(),removeEventListener("scroll",zo,{capture:!0}),Ze.removeEventListener("pointerdown",Jo),Ze.removeEventListener("pointerup",no),Ze.removeEventListener("pointercancel",no),Ze.removeEventListener("pointerenter",ht),Ze.removeEventListener("pointerleave",No),delete T.dataset.glassReady,delete T.dataset.glassTone,T.style.removeProperty("--glass-bend");for(const K of we)for(const et of["--glass-drop-x","--glass-drop-size","--glass-drop-out"])K.el.style.removeProperty(et);F.style.scale="",se.current=null,ie.current=null,le.current=null,so()}},[o,c,d,k,I,Se,M,A,E,m,P]),Ka(sa,{children:[Dt(zs,{}),Dt("canvas",{ref:fe,"aria-hidden":!0,style:{position:"absolute",zIndex:-1,maxWidth:"none",pointerEvents:"none",width:0,height:0}})]})}export{zs as G,Nt as S,Es as a,Us as b,X as c,bs as d,Ds as e,zt as f,Cs as g,ts as h,Je as l,Ro as m,St as s};
