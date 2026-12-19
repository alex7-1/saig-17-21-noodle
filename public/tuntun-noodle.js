(()=>{
const createRoom=(function createRoom(root,bridge){
"use strict";
const document=root;
const assets={"mode":"site","catalog":[{"id":"noodle","name":"面馆经营台","orders":[17,18,19,20,21]}],"topics":{"17":["扫码点单","怎样少点错一碗？","先选面和份量，再把每碗的辣度、忌口分开写。","对照数量和合计，最后由顾客确认。"],"18":["记账备料","今天的账怎么记？","先把收入、进货和其他支出分开，再逐项核对金额。","备料前对照现有库存、近期用量和可能的损耗。"],"19":["评价回复","客人说等太久，怎么回？","可以写“让您久等了，真抱歉。方便说下大概时段吗？我们好核对出餐情况。”","去掉顾客资料和没有把握的承诺，再由店主发送。"],"20":["面馆海报","海报写什么好？","试试“鱼籽轻轻一爆，炸酱裹满每一根面”。主图给一碗刚拌好的面。","核对菜品和店名，价格与营业时间以门店确认为准。"],"21":["回头客","怎样邀请老顾客？","先选愿意接收消息的顾客，再拟一句简短的到店邀请。","核对活动期限和退订方式，发送由店主决定。"]},"photo":"face-2f741b9ef8f8d091.png","bank":"","ranges":{"spark_cut9":[184,1951],"calm_cut9":[2205,2426],"sweet_cut9":[4701,1590],"bright_cut9":[6361,1898]},"art":[],"pictures":[],"css":"/* 衣橱、圆桌和浮动助手使用同一组分层装扮。 */\n.pwPet{position:relative;display:block;width:100%;height:auto;aspect-ratio:8/9;isolation:isolate;pointer-events:none;user-select:none;--pwEase:cubic-bezier(.27,.75,.22,1)}\n.pwPose,.pwSkin,.pwLayer,.pwSkin img,.pwSkin i{display:block;position:absolute;inset:0;width:100%;height:100%;pointer-events:none}\n.pwPet .pwLayer,.pwDetail .pwLayer{display:block;overflow:visible;max-width:none;max-height:none;stroke:none}\n.pwPet .pwSkin img{object-fit:fill;max-width:none;max-height:none}\n.pwSkin{isolation:isolate;mask-image:linear-gradient(black 93%,transparent 98%)}\n.pwSkin i{background:linear-gradient(166deg,var(--pwLight) 10%,var(--pwDark) 33%,transparent 48%,transparent 55%,var(--pwLight) 62%,var(--pwDark) 94%);mask:var(--portrait) center / 100% 100% no-repeat;-webkit-mask:var(--portrait) center / 100% 100% no-repeat;mix-blend-mode:color}\n.pwSkin i:after{content:'';position:absolute;inset:0;background:linear-gradient(transparent 8%,var(--pwLight) 16%,transparent 38%);opacity:.28}\n.pwLid{position:absolute;background:var(--pwLight);width:15.5%;height:14.5%;top:31.3%;border-radius:50%;box-shadow:0 0 3px var(--pwLight);scale:1 0;animation:pwBlink 4.2s ease-in-out infinite}\n.pwLid:after{content:'';position:absolute;left:8%;top:20%;width:84%;height:48%;box-shadow:0 .06em #173558;border-radius:50%;border-bottom:2px solid #16365c}\n.pwLid.pLeft{left:23%}.pwLid.pRight{right:23%}\n.pwClothes,.pwHat,.pwBag,.pwBehind,.pwItem{filter:drop-shadow(0 1.6px 1.3px #33356740)}\n.pwBehind{filter:drop-shadow(0 0 1.5px #768ebe75)}.pwBag{transform-origin:68% 71%;animation:pwSway 3s ease-in-out infinite}\n.pwPose{transform-origin:50% 93%;animation:pwBob 3.8s ease-in-out infinite}\n.pw-nod .pwPose{animation-name:pwNod}.pw-bounce .pwPose{animation-name:pwHop;animation-duration:3.1s}\n.pw-roll .pwPose{animation:pwRoll 4.2s var(--pwEase) infinite}\n.pw-kiss .pwPose{animation-name:pwKiss}.pw-sleep .pwPose{animation-name:pwSleep;animation-duration:5.2s}\n.pw-sleep .pwLid{scale:1;animation:none}.pwPose.pwEncore{animation-duration:2.2s}\n.pwLove,.pwZ{position:absolute;left:87%;top:20%;font:900 1.2em/1 Arial,sans-serif;opacity:0;color:#ff5483;animation:pwLove 3.8s ease-out infinite;filter:drop-shadow(0 2px 0 white)}\n.pwZ{color:#5473c3;animation-duration:5.2s}.pwPet i{font-style:normal}\n@keyframes pwBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-3%) rotate(2deg)}}\n@keyframes pwBlink{0%,36%,43%,100%{scale:1 0}39%,41%{scale:1 1}}\n@keyframes pwSway{50%{transform:rotate(6deg)}}\n@keyframes pwHop{0%,8%,38%,63%,100%{transform:none}5%,32%,58%{transform:scale(1.05,.94)}19%{transform:translateY(-10%) rotate(-5deg)}47%{transform:translateY(-7%) rotate(5deg)}}\n@keyframes pwNod{0%,34%,62%,100%{transform:none}18%,49%{transform:scale(1.035,.9) rotate(-5deg)}}\n@keyframes pwRoll{0%{transform:perspective(700px) rotateY(0)}40%{transform:perspective(700px) translateY(-4%) rotateY(355deg)}55%,100%{transform:perspective(700px) rotateY(360deg)}}\n@keyframes pwKiss{18%{transform:rotate(7deg) scale(1.03)}32%{transform:rotate(-3deg) translateY(-4%)}50%{transform:none}}\n@keyframes pwLove{0%,10%{transform:translate(-5px,10px) scale(.5);opacity:0}26%,42%{opacity:1}55%,100%{transform:translate(11px,-23px) scale(1.35);opacity:0}}\n@keyframes pwSleep{50%{transform:rotate(7deg) scale(1.015,.945)}}\n.pwIcon{display:block;width:20px;height:20px;flex-shrink:0;pointer-events:none}\n.pwBanner{width:100%;border:1px solid #cfe7ff;border-radius:21px;padding:13px 15px;display:flex;align-items:center;gap:14px;background:linear-gradient(115deg,#c7f5ff,#eef9ff 66%,#e0eaff);text-align:left;color:#142f53;margin:0 0 14px;cursor:pointer}\n.pwBanner .pwMini{display:block;width:58px;padding-top:5px;flex:none}\n.pwBanner b{display:block;font-size:19px;overflow-wrap:anywhere}\n.pwBanner small{color:#426486;font-size:12px}\n.pwBanner strong{margin-left:auto;display:flex;align-items:center;white-space:nowrap;gap:4px;background:white;color:#0b61e8;padding:8px 10px;border-radius:30px;font-size:13px}\n.pwBanner .pwIcon{width:14px;height:14px}\n.pwTiny.palFace{display:inline-block;width:var(--pwSize);height:calc(var(--pwSize) * 1.125);position:relative;flex:none;vertical-align:middle}\n.pwTiny .pwPet,.ttBuddy .pwPet{font-size:12px}\n.ttBuddy>.pwPet{width:61px;margin:auto;filter:drop-shadow(0 4px 4px #26488235)}\n#palTable .pwPet{font-size:12px}\n#palTable .pwPet .pwPose{animation-duration:5s}\n#palTable .speaker .pwPose,#palTable .receiving .pwPose,#palTable .rtPeer .pwPose,#palTable .pw-roll .pwPose,.pwTiny .pwPose{animation:none}\n#palTable .pw-bunny .pwBehind{transform:translateY(9%) scale(.94);transform-origin:50% 20%}\n#palTable .pw-bunny{transform:scale(.92) translateY(3%)}\n#palTable .pw-sleep .pwLid{scale:1 0}\n#palTable .pwLove,#palTable .pwZ,.pwTiny .pwLove,.pwTiny .pwZ{display:none}\nbody[data-page=\"palDress\"] .wrapbox{padding-bottom:0}\nbody[data-page=\"palDress\"] #ttBuddy,body[data-page=\"palDress\"] #palBell{display:none}\n.pwRoom,.pwRoom *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}\n.pwRoom{--accent:#2269f4;--ink:#112f55;--dim:#537296;max-width:1080px;margin:0 auto;color:var(--ink);font:500 15px/1.35 \"Microsoft YaHei\",\"PingFang SC\",system-ui,sans-serif;container:pwRoom / inline-size;isolation:isolate}\n.pwRoom button{min-width:0;min-height:0;margin:0;padding:0;appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;cursor:pointer;color:inherit;line-height:1.28;font:inherit;font-weight:650;touch-action:manipulation;user-select:none;background:none;border:none;box-shadow:none;transition:scale .16s,background .16s,border-color .16s}\n.pwRoom button:not(:disabled):active{scale:.96}.pwRoom button:focus-visible{outline:3px solid #155dbd;outline-offset:3px}\n.pwRoom button:disabled{cursor:default}\n.pwRoom .pwTop{height:56px;padding:0 2px;display:flex;justify-content:space-between;align-items:center;position:relative}\n.pwTop>div{display:flex;gap:8px}\n.pwTop h1{position:absolute;margin:0;inset:auto 0;pointer-events:none;font-size:19px;line-height:1.3;font-weight:850;letter-spacing:1px;text-align:center;color:#132f54}\n.pwRoom .pwCircle{border-radius:50%;background:#fff;font-size:12px;box-shadow:0 3px 8px #3059950d,inset 0 0 0 1px #e4edf9;width:34px;height:34px;color:#245795}\n.pwCircle .pwIcon{width:17px;height:17px}\n.pwCircle:disabled{opacity:.42}\n.pwRoom .pwMain{border-radius:27px;background:#fff;box-shadow:0 8px 26px #344c8010;display:grid;grid-template-columns:100%;overflow:clip;align-items:stretch}\n.pwStudio{--pwSky:#9cdcff;isolation:isolate;position:relative;overflow:hidden;height:clamp(246px,min(81cqw,38dvh),390px);min-width:0;background:linear-gradient(161deg,#a5ddff 0%,#d1f6fc 55%,#a7d8ff 100%);background:linear-gradient(155deg,color-mix(in srgb,var(--pwAccent) 55%,#c7edff),#e2fafc 55%,color-mix(in srgb,var(--pwAccent) 43%,#a8defa));border-radius:0 0 45% 45% / 0 0 5% 5%}\n.pwStudio:before{content:'';position:absolute;inset:0;z-index:-1;background:radial-gradient(ellipse at 50% 44%,#fff 0%,#ffffff73 26%,transparent 62%),radial-gradient(ellipse at 77% 23%,#fff6bb94,transparent 23%)}\n.pwCloud{position:absolute;width:37%;height:7%;background:linear-gradient(white,#ffffff7d);border-radius:42px;z-index:-1;opacity:.8}\n.pwCloud:before,.pwCloud:after{content:'';position:absolute;bottom:35%;width:42%;aspect-ratio:1;border-radius:100% 100% 0 0;background:linear-gradient(white 65%,#fdfefe00);left:20%}\n.pwCloud:after{width:27%;left:58%}.pwC1{left:-15%;top:46%}.pwC2{right:-19%;top:34%;scale:.83}\n.pwWave{position:absolute;left:-15%;right:-15%;height:39%;top:72%;border-radius:50% 50% 0 0;background:linear-gradient(#ecffffa6,#a8dcffb8);border-top:1.5px solid #fff9}\n.pwPod{position:absolute;top:66%;height:18%;width:66%;left:17%;border-radius:50%;box-shadow:0 4px 0 #8ad2f2,0 8px 0 #67b4e6,0 12px 0 #fff,0 15px 0 #acdaf5,0 22px 18px #3c88c555;background:linear-gradient(#c0e6fc,#fff);border:3px solid #fff}\n.pwPod:before{content:'';position:absolute;inset:9% 3%;border-radius:50%;border:1px solid #a7cfec;box-shadow:inset 0 0 8px #fff}\n.pwPod i{position:absolute;inset:29% 21% 15%;background:radial-gradient(ellipse,#5283b78a,transparent 67%);border-radius:50%}\n.pwRoom .pwStar{position:absolute;height:60%;aspect-ratio:8/9;top:16.5%;left:50%;transform:translateX(-50%);filter:drop-shadow(0 8px 7px #2b67a441);font-size:24px;z-index:1;overflow:visible}\n.pwStar .pw-bunny{scale:.92;transform-origin:50% 100%}\n.pwDeco{position:absolute;display:block;aspect-ratio:1;pointer-events:none;animation:pwGlimmer 3.5s ease-in-out infinite}\n.pwGlint{background:#fff;clip-path:polygon(50% 0%,65% 37%,100% 50%,65% 63%,50% 100%,35% 63%,0% 50%,35% 37%);filter:drop-shadow(0 2px 4px #f4a026)}\n.pwGlint:nth-child(odd){background:#ffc54b;scale:1.35}\n.pwFloat{border-radius:50%;background:radial-gradient(circle at 30% 20%,white 8%,transparent 30%),linear-gradient(145deg,#fff3,#78d6ed33,#ffbef092);box-shadow:0 0 0 1px #fff,inset 0 1px 5px white}\n@keyframes pwGlimmer{50%{transform:translateY(-9px) rotate(24deg);opacity:.55}}\n.pwRoom .pwName,.pwRoom .pwReset,.pwCaption{display:flex;gap:5px;align-items:center;position:absolute;color:#18426d;border:1px solid #fffc;background:#ffffff8a;border-radius:28px;backdrop-filter:blur(10px);font-size:12px;font-weight:650;padding:6px 10px}\n.pwCaption{left:13px;top:13px}.pwCaption .pwIcon{fill:#fff6bd;stroke:#e49a1d}\n.pwRoom .pwReset{right:13px;top:13px}\n.pwRoom .pwName{background:#fff;bottom:4.7%;z-index:2;left:50%;transform:translateX(-50%);padding:7px 17px;gap:9px;white-space:nowrap;font-size:16px;box-shadow:0 4px 12px #2278be26}\n.pwStudio .pwIcon{width:15px;height:15px}.pwName .pwIcon{color:#2974e2}\n.pwShelf{min-width:0;padding:0 14px 14px;display:flex;flex-direction:column;justify-content:space-between;background:#fff;border-radius:22px}\n.pwTabs{display:grid;grid-template-columns:repeat(9,minmax(0,1fr));gap:1px;margin:8px -5px 13px;border-bottom:1px solid #edf2fb}\n.pwRoom .pwTab{position:relative;font-size:clamp(12px,3.8cqw,15px);height:42px;font-weight:640;color:#647893}\n.pwRoom .pwTab[aria-pressed=true]{color:#1763ef;font-weight:850}\n.pwTab[aria-pressed=true]:after{content:'';position:absolute;bottom:0;left:24%;width:52%;height:3px;background:#2372fc;border-radius:6px}\n.pwGrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}\n.pwGrid.grid-color,.pwGrid.grid-hat{grid-template-columns:repeat(4,minmax(0,1fr))}\n.pwRoom .pwCell{position:relative;flex-direction:column;gap:0;overflow:hidden;font-size:12px;font-weight:650;border-radius:17px;border:1.5px solid #ebf0f9;background:linear-gradient(150deg,var(--pwTile),#fff 95%);height:clamp(91px,min(31cqw,14.4dvh),137px);padding-bottom:6px}\n.pwCell .pwModel{flex:1;min-height:0;display:flex;justify-content:center;align-items:center;position:relative;width:100%;padding-top:6px}\n.pwModel .pwPet{height:85%;width:auto;max-width:80%;font-size:10px;filter:drop-shadow(0 4px 3px #3156812d)}\n.pwModel .pw-bunny{height:75%;translate:0 5%}\n.pwGrid:not(.grid-move) .pwPet *{animation:none!important}\n.pwModel .pwDetail{position:relative;display:block;height:93%;aspect-ratio:8/9;width:auto;max-width:94%}\n.pwModel .pwIcon{width:32px;height:32px;color:#87a0ba;stroke-width:1.4px}\n.pwModel .pwOrb{display:block;height:65%;aspect-ratio:1;border-radius:100%;background:radial-gradient(ellipse at 34% 20%,#fff 0%,#fff8 8%,transparent 25%),radial-gradient(circle at 40% 24%,var(--a) 36%,var(--b) 80%,var(--a));box-shadow:inset 0 0 4px #fff6,0 4px 7px #284a7833,0 0 0 3px white}\n.pwRoom .pwCell[aria-pressed=true]{border:2px solid var(--accent);box-shadow:0 2px 7px #3776fa22;color:#125dd9}\n.pwCell>i{position:absolute;right:-1px;top:-1px;width:22px;height:21px;background:var(--accent);display:grid;place-items:center;border-radius:0 0 0 13px;color:white}\n.pwCell>i .pwIcon{width:14px;height:14px;stroke-width:3}\n.pwActions,.pwModal>div{display:grid;grid-template-columns:1fr 1.55fr;gap:10px;margin-top:15px}\n.pwRoom .pwSave,.pwRoom .pwRandom{height:46px;font-size:15px;border-radius:16px;font-weight:750;gap:8px}\n.pwRoom .pwRandom{background:#eff5ff;color:#2154a0}\n.pwRoom .pwSave{background:linear-gradient(118deg,#185bee,#2993ff);box-shadow:0 4px 9px #2064ed36;color:white}\n.pwRoom .pwSave:disabled{background:#e5f7f1;color:#08765e;box-shadow:none}\n.pwDialog{width:min(330px,90vw);border:0;border-radius:22px;padding:21px;margin:auto;color:var(--ink);background:#fff;box-shadow:0 20px 70px #12334d40}\n.pwDialog::backdrop{background:#102b505e;backdrop-filter:blur(5px)}\n.pwDialog h2{margin:0 0 14px;font-size:19px}\n.pwDialog input{display:block;width:100%;height:46px;border:1px solid #c9daef;border-radius:12px;background:#f6faff;padding:0 14px;margin:6px 0;color:var(--ink);font:inherit;font-size:17px}\n.pwDialog label{color:#366192;font-size:13px}.pwDialog label small{float:right}\n.pwDialog [role=alert]{color:#b33451;font-size:12px}\n.pwInfo:not(:empty){position:fixed;left:50%;top:14%;transform:translateX(-50%);z-index:50;max-width:90vw;background:#142e51f2;color:#fff;padding:11px 20px;font-size:14px;border-radius:20px;box-shadow:0 7px 24px #172f5620}\n@media(max-height:720px){.pwRoom .pwTop{height:47px}.pwRoom .pwStudio{height:230px}.pwRoom .pwCell{height:88px}.pwShelf{padding:0 10px 10px}.pwTabs{margin:4px -4px 8px}.pwActions{margin-top:10px}.pwRoom .pwName{font-size:14px;padding:6px 14px}}\n@container pwRoom (min-width:690px){\n .pwRoom .pwMain{grid-template-columns:45% 55%}\n .pwRoom .pwStudio{height:100%;min-height:490px;border-radius:0}\n .pwRoom .pwShelf{padding:15px 22px 25px}\n .pwRoom .pwGrid{gap:12px}\n .pwRoom .pwCell{height:clamp(119px,14cqw,179px);font-size:14px}\n .pwRoom .pwStar{max-width:66%;height:auto;top:auto;bottom:23%;width:61%}\n .pwRoom .pwTop{height:75px}\n .pwRoom .pwName{bottom:8%}\n .pwRoom .pwPod{width:82%;left:9%}\n}\n/* 性格试演和圆桌共用图标与动作 */\n.pt-yuan{--ptInk:#ac4700;--ptBg:#ffebcd;--ptColor:#ff9624;--ptDance:ptHop;--ptListen:ptStart}\n.pt-wen{--ptInk:#1c5db4;--ptBg:#dfedff;--ptColor:#4287f7;--ptDance:ptNod;--ptListen:ptStudy}\n.pt-meng{--ptInk:#bf3467;--ptBg:#ffe4ef;--ptColor:#fd679d;--ptDance:ptSway;--ptListen:ptLean}\n.pt-qiao{--ptInk:#7043bd;--ptBg:#eee4ff;--ptColor:#9b6bfc;--ptDance:ptDash;--ptListen:ptPeek}\n.ptBadge{display:inline-flex;align-items:center;justify-content:center;gap:3px;padding:3px 7px;border-radius:20px;font-size:12px;font-weight:750;color:var(--ptInk);background:var(--ptBg);line-height:1.28;white-space:nowrap;vertical-align:middle}\n.ptBadge .pwIcon,.ptEmblem .pwIcon{width:14px;height:14px;stroke:currentColor;fill:none;stroke-width:2.2}\n.ptBadge.pt-yuan svg,.ptBadge.pt-meng svg{fill:currentColor}\n.ptIdentity{display:flex;position:absolute;z-index:3;left:50%;transform:translateX(-50%);bottom:4.7%;border-radius:26px;padding:3px 7px;background:white;box-shadow:0 4px 12px #2278be26}\n.pwRoom .ptIdentity .pwName{background:none;backdrop-filter:none;padding:4px 10px 4px 6px;box-shadow:none;position:static;transform:none;gap:6px;border:none}\n.pwRoom .ptIdentity .ptLabel{padding:1px 0}\n.pwRoom .ptTry .pwStar{height:52%;width:auto;top:24%;bottom:auto}\n.ptSpeech{position:absolute;z-index:2;top:5%;left:50%;transform:translateX(-50%);color:var(--ptInk);background:white;border-radius:22px;box-shadow:0 4px 14px #2356aa1a;font-size:clamp(13px,3.8cqw,18px);font-weight:760;white-space:nowrap;padding:.55em 1.15em}\n.ptSpeech:before{content:'';position:absolute;bottom:-5px;left:calc(50% - 6px);width:12px;height:12px;background:white;transform:rotate(45deg);border-radius:2px}\n.pwGrid.grid-persona{grid-template-columns:repeat(2,minmax(0,1fr))}\n.pwRoom .ptCell.pwCell{gap:4px;padding:5px 8px;color:var(--ptInk);font-size:15px}\n.pwRoom .ptCell small{width:100%;text-overflow:ellipsis;overflow:hidden;white-space:nowrap;font-size:12px;color:#516585;font-weight:550}\n.ptEmblem{display:grid;place-items:center;width:clamp(32px,10cqw,50px);aspect-ratio:1;border-radius:35%;background:linear-gradient(155deg,#fff8,transparent 58%),var(--ptColor);color:#fff;box-shadow:inset 0 0 0 2px #ffffff38,inset 0 -3px 5px #3615511a,0 3px 6px #15395c1a;transform:rotate(-7deg);margin:2px}\n.ptEmblem .pwIcon{width:62%;height:62%;stroke-width:2.4}\n.pt-yuan .ptEmblem svg,.pt-meng .ptEmblem svg{fill:#fff}\n.pwDialog textarea{width:100%;display:block;resize:none;margin:6px 0;padding:12px;font:inherit;font-size:16px;color:#153253;border-radius:14px;border:1px solid #c9daef;background:#f6faff}\n.ptTry .pwStar .pwPose{animation:var(--ptDance) 2.45s ease-in-out infinite;transform-origin:50% 87%}\n.ptTry .pwLid{scale:1 0}.ptTry .pwZ,.ptTry .pwLove{display:none}\n.ptTry.pt-qiao .pwLid.pLeft,#palTable .speaker.pt-qiao .pwLid.pLeft{animation:ptWink 2s ease-in-out infinite}\n.ptTry.pt-meng .pwStar:after{content:'♥';position:absolute;right:-5%;top:30%;color:#ff5185;animation:pwLove 2.4s ease infinite;filter:drop-shadow(0 2px 0 white)}\n@container pwRoom (min-width:690px){\n .ptIdentity{bottom:8%}.pwRoom .ptTry .pwStar{height:auto;top:auto;bottom:23%;width:54%}\n .pwRoom .ptCell.pwCell{gap:7px;font-size:17px}.pwRoom .ptCell small{font-size:14px}\n}\n@media(max-height:720px){.pwRoom .ptCell.pwCell{gap:2px;font-size:14px}.ptEmblem{width:29px}}\n@keyframes ptHop{0%,55%,100%{transform:none}9%{transform:scale(1.05,.94)}20%{transform:translateY(-13%) rotate(6deg)}32%{transform:scale(1.03,.96)}43%{transform:translateY(-6%) rotate(-4deg)}}\n@keyframes ptNod{0%,62%,100%{transform:none}15%,48%{transform:translateY(4%) scale(1.02,.92) rotate(2deg)}31%{transform:translateY(-2%)}}\n@keyframes ptSway{0%,85%,100%{transform:none}20%,32%{transform:rotate(-11deg) translateY(-4%)}54%,65%{transform:rotate(8deg) translateY(-2%)}}\n@keyframes ptDash{0%,70%,100%{transform:none}15%{transform:translateX(-6%) rotate(-6deg)}27%,42%{transform:translateX(6%) rotate(7deg) scale(1.04)}57%{transform:translateY(-5%) rotate(-2deg)}}\n@keyframes ptWink{0%,24%,46%,100%{scale:1 0}29%,42%{scale:1}}\n@keyframes ptStart{35%{transform:translateY(-9%) scale(1.04)}65%{transform:scale(1.04,.94)}}\n@keyframes ptStudy{40%,65%{transform:translateY(5%) scale(1,.94)}}\n@keyframes ptLean{30%,70%{transform:rotate(-10deg) scale(1.03)}}\n@keyframes ptPeek{25%{transform:translateX(-7%) rotate(-6deg)}66%{transform:translateX(5%) rotate(4deg)}}\n#palTable .seat.ptAgreed .pwPet .pwPose{animation:pwBob 2s ease-out 1}\n#palTable .seat.ptAgreed .pw-bounce .pwPose{animation-name:pwHop}\n#palTable .seat.ptAgreed .pw-nod .pwPose{animation-name:pwNod}\n#palTable .seat.ptAgreed .pw-roll .pwPose{animation-name:pwRoll}\n#palTable .seat.ptAgreed .pw-kiss .pwPose{animation-name:pwKiss}\n#palTable .seat.ptAgreed .pw-kiss .pwLove{display:block;animation-iteration-count:1;animation-duration:2.2s}\n#palTable .seat.ptAgreed .pw-sleep .pwPose{animation-name:pwSleep}\n#palTable .seat.ptAgreed.receiving .pwPet .pwPose,#palTable .seat.ptAgreed.receiving .pwLove{animation-delay:.7s}\n.palPage .palBar{width:100%;display:flex;align-items:center;gap:9px;padding:8px 13px;color:#113a65;background:linear-gradient(112deg,#eef8ff,white);border:1px solid #d6e8fe;border-radius:20px;margin-bottom:12px}\n.palPage .palBar b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}\n.palPage .palBar>span:last-child{white-space:nowrap;margin-left:auto;font-size:13px;font-weight:650;color:#155fd8}\n.palPage .ptQuick{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}\n.palPage .ptQuick small{overflow-wrap:anywhere}\n.ptTry.pt-meng .pwStar:after{pointer-events:none}\n@media(prefers-reduced-motion:reduce){.ptTry .pwStar:after{animation:none!important}}\n.pwRoom .pwActions{grid-template-columns:1fr 1.08fr 1.4fr;gap:7px}\n.pwRoom .pwActions button{font-size:clamp(12px,3.8cqw,15px);gap:4px}\n.pwRoom .pwActions .ptPractice{background:#eee9ff;color:#6332b7}\n.pwRoom .pwActions .pwIcon{width:16px;height:16px}\n.ptShow{width:min(94vw,480px);max-width:96vw;max-height:94dvh;padding:14px;border:0;border-radius:26px;margin:auto;background:#fff;color:#123052;box-shadow:0 20px 70px #12334d40;overscroll-behavior:contain}\n.ptShow::backdrop{background:#102b5069;backdrop-filter:blur(7px)}\n.ptShow header{display:flex;align-items:center;gap:8px;margin-bottom:10px;font-size:18px}\n.ptShow header small{font-size:11px;padding:3px 8px;border-radius:14px;background:#f1edff;color:#683bb8}\n.ptShow header button{margin-left:auto}\n.ptShow footer{display:grid;grid-template-columns:1fr 1fr 1.2fr;gap:7px;margin-top:12px}\n.ptShow #palTable .rtTools{display:none}\n.ptShow #palTable .rtNote{min-height:84px}\n.ptShow #palTable .rtNote p{margin:4px 0}\n.ptShow #palTable .palSeat{cursor:default;opacity:1}\n.ptShow #palTable .palRing{position:relative}\n.ptShow #palTable .rtTrace{min-height:43px}\n@media(max-width:350px){.pwRoom .pwActions .pwIcon{width:13px}.ptShow{padding:10px}}\n.palAct{display:inline-block;margin-right:6px;padding:1px 7px;border-radius:6px;font-size:12px;font-weight:700;line-height:1.6;vertical-align:1px;white-space:nowrap;background:#eef2f6;color:#4b6478}\n.palAct.a-up{background:#fff0e6;color:#c2490c}.palAct.a-down{background:#e8f1ff;color:#1d5fc4}.palAct.a-mix{background:#f3ebff;color:#6f3fc8}\n.palAct.a-no{background:#f2f3f5;color:#6b7580}.palAct.a-yes{background:#e3f6ec;color:#0a7763}.palAct.a-late{background:#fff7d6;color:#8a6400}\n.palAct.a-idea{background:#fff3c4;color:#8a5a00}.palAct.a-bid{background:#ffe7ef;color:#c0275d}.palAct.a-ask{background:#e6f6f3;color:#087564}\n.palSetup h2{font-size:19px;margin:0}\n.palSetupHead{display:flex;align-items:center;gap:12px;margin-bottom:6px}\n.palSetup label{display:block;margin-top:10px}\n.palSetup textarea{width:100%}\n.palPersona.four{grid-template-columns:repeat(2,minmax(0,1fr))}\n.palSetup .palPersona{margin-top:6px}\n.palSample{display:flex;align-items:center;gap:8px;margin:10px 0 2px;padding:8px 10px;border-radius:12px;background:#f2faf5;font-size:13.5px;color:#2d5a4f}\n.palSample p{margin:0}\n.palPage .palSetup{background:linear-gradient(155deg,#def4ff 0%,#fff 42%);border:1px solid #dfeeff;border-radius:22px}\n.palPage .palSetupHead{padding:4px 6px 6px;color:#153b69}\n.palPage .palSetupHead small{font-size:12px;color:#527196}\n.palPage .palSetup .palSample{margin:12px 0}\n.palSetup .ptSetupActions{display:grid;grid-template-columns:1fr 1.5fr;gap:8px}\n.palSetup .ptSetupActions button{margin:0}\n.palPage .palStage .ptRoundPick{display:inline-flex;align-items:center;padding:0;background:none;margin:0 auto 0 6px;min-height:32px;border:none;box-shadow:none}\n.palPage .palStage .ptRoundPick .ptBadge{font-size:11px}\n@media(max-width:350px){.palPage .ptRoundPick svg{display:none}.palPage .palStage .ptRoundPick{margin-left:0}}\n.palSetupHead .ptFirstFace{display:block;width:70px;flex-shrink:0;filter:drop-shadow(0 5px 5px #226bb52b)}\n.palSetupHead .ptFirstFace .pwPose{animation:var(--ptDance) 2.4s ease-in-out infinite}\n.palSetupHead>.ptBadge{margin-left:auto}\n.palPage .palSetup .palSample{background:#edf5ff;border-radius:16px;color:#24558b}\n.palPage .palSetup .palPick{border-radius:16px;display:grid;gap:4px;padding:12px}\n.palPage .palSetup .palPick.on{background:#f0f6ff;box-shadow:0 2px 6px #13427c16}\nbody:has(#palSetup) .ttBuddy:not(.dragging){transform:translateX(34px) scale(.72)}\nbody:has(#palSetup) .ttBuddy[data-side=\"l\"]:not(.dragging){transform:translateX(-34px) scale(.72)}\n.palHero>.palSetup,.palHero>.pwBanner{flex:1;min-width:0}\n@media(prefers-reduced-motion:reduce){.pwRoom *,.pwPet *{animation:none!important;transition:none!important}}\n/* 衣橱试听与圆桌共用的语音键 */\n.pwRoom .pvSwitch,#palTable .pvSwitch{display:inline-flex;align-items:center;justify-content:center;gap:4px;line-height:1;flex:none;white-space:nowrap;min-height:32px;margin:0;padding:6px 10px;background:#fff;color:#386496;border:1px solid #dfeaf9;border-radius:20px;box-shadow:none;font-size:12px;font-weight:720}\n.pwRoom .pvSwitch[aria-pressed=true],#palTable .pvSwitch[aria-pressed=true]{color:#145cc9;background:#e6f3ff;border-color:#cfe4ff}\n.pvSwitch svg{width:16px;height:16px}\n#palTable .rtHead>div{flex:1}\n.pwRoom .ptShow header .pvSwitch{margin-left:auto}\n.pwRoom .ptShow header .pvSwitch+button{margin-left:0}\n.pwRoom .pvAuto[aria-pressed=false] .ptBadge{background:#fff;color:#54709a}\n.pwRoom .pvAuto[aria-pressed=true] .ptBadge{box-shadow:0 0 0 1px var(--ptColor)}\n.pvBars{display:inline-flex;vertical-align:middle;align-items:center;gap:2px;height:16px;margin-right:8px;color:var(--ptColor)}\n.pvBars i{width:3px;height:6px;border-radius:6px;background:currentColor}\n.pvBars i:nth-child(2){height:14px}.pvBars i:nth-child(3){height:10px}\n@media(min-width:380px){.pwRoom .pvSwitch,#palTable .pvSwitch{min-height:36px;font-size:13px}}\n@media(max-width:365px){.ptShow header{font-size:16px;gap:5px}.ptShow header small{padding:3px 4px;font-size:10px}.pwRoom .pvGrid .pwCell{padding-inline:3px}.pwRoom .pvGrid small{font-size:11px}}\n@media(prefers-reduced-motion:no-preference){\n .pwStudio[data-speaking] .pvBars i{animation:pvListen .52s -.17s alternate infinite}\n .pwStudio[data-speaking] .pvBars i:nth-child(2n){animation-delay:-.51s}\n .pwStudio[data-speaking] .pvBars i:nth-child(3){animation-delay:-.31s}\n #rtStage[data-speaking] .speaker .voice i,#rtStage[data-speaking] .speaker .mouth,#rtStage[data-speaking] .speaker .halo{animation-iteration-count:infinite}\n .pwStudio[data-speaking] .ptSpeech{box-shadow:0 0 0 2px var(--ptColor),0 5px 16px #2654ab26}\n}\n@keyframes pvListen{0%{transform:scaleY(.5)}50%{transform:scaleY(1.3)}100%{transform:scaleY(.8)}}\n\n:host{display:block;color-scheme:light;--green:#164f47;--ink:#1a3b36;--muted:#667971;--terra:#ab402d;--line:#dcdcd0;--paper:#f8f6ee;--song:\"STZhongsong\",\"Songti SC\",\"SimSun\",serif;font:15px/1.6 \"Microsoft YaHei\",\"PingFang SC\",system-ui,sans-serif;color:var(--ink);background:var(--paper);container:book / inline-size}\n*,*:before,*:after{box-sizing:border-box}\n#stage{min-height:100dvh;background:radial-gradient(ellipse at 2% 83%,#ede7d7a1,transparent 58%),linear-gradient(180deg,#f9f8f2,#f8f6ed);padding:0 max(22px,calc((100% - 1140px) / 2)) 32px}\n:host([data-embedded]) #stage{min-height:0}\n#stage :is(h1,h2,p){margin:0}\n#stage :is(button,input,select){font:inherit;color:inherit}\n#stage button{cursor:pointer;appearance:none;background:none;border:0;display:inline-flex;align-items:center;justify-content:center;gap:6px;margin:0;padding:0}\n#stage :is(button,input,select):focus-visible{outline:3px solid #d87837;outline-offset:3px}\n#stage button:disabled{opacity:.6}\n#stage button:hover{filter:brightness(.93)}\n#stage .mast{display:flex;align-items:center;gap:30px;min-height:86px;border-bottom:1px solid #153f3729}\n.brand,.picker,.people,.switch,.tag,.actor,.board-top,.write,.actions,.catalog,.caption{display:flex;align-items:center}\n.brand{gap:12px;flex-shrink:0}\n.brand strong{font:700 25px/1.1 var(--song);letter-spacing:2px;color:var(--green)}\n.seal,.calligraphy i{display:grid;place-items:center;background:var(--terra);color:#fff7e2;border-radius:4px;box-shadow:inset 0 0 0 2px var(--terra),inset 0 0 0 3px #f7dbc4;transform:rotate(-4deg);font:700 23px/1 var(--song);width:36px;height:36px}\n.picker{position:relative;max-width:210px}\n#stage .picker select{appearance:none;display:block;width:174px;max-width:100%;border:1px solid #d3dad0;border-radius:9px;cursor:pointer;background:#fffdf6aa;padding:8px 31px 8px 14px;font-weight:600;font-size:14px}\n.picker svg{position:absolute;right:9px;pointer-events:none}\n.people{margin-left:auto;gap:14px}\n.people small{font-size:13px;color:var(--muted)}\n.switch{background:#e8ebe2;padding:4px;border-radius:24px}\n#stage .switch button{min-width:65px;height:34px;border-radius:22px;font-size:14px;font-weight:600}\n#stage .switch button[aria-pressed=true]{background:var(--green);color:white;box-shadow:0 2px 6px #304e3517}\n#stage .round{border:1px solid #c9d4c9;width:34px;height:34px;border-radius:50%}\n.heading{padding:clamp(22px,3.8vh,44px) 0 24px}\n.chapter{font-size:14px;font-weight:600;color:#956038;letter-spacing:2px;display:flex;align-items:center;gap:12px}\n.chapter i{width:26px;height:1px;background:#a86f40}\n#stage h1{font:700 clamp(32px,4cqw,49px)/1.25 var(--song);letter-spacing:2px;margin-top:8px}\n.layout{display:grid;grid-template-columns:1.28fr 1fr;gap:clamp(30px,4cqw,60px);align-items:start}\n.canvas,.board,.frame,.tag,.bubble,.seat{min-width:0}\n.canvas{padding-top:2px}\n.paper{position:relative;isolation:isolate;aspect-ratio:148/105;background:#fcf1da;border:1px solid #dbcdb5;box-shadow:0 14px 26px -14px #4c331644,0 1px 3px #4c33161b;padding:2.6%;container:card / inline-size}\n.frame{height:100%;display:flex;align-items:center;justify-content:space-evenly;position:relative;border:1px solid #ac925c96;overflow:hidden}\n.hero{width:64%;height:auto;mix-blend-mode:multiply;clip-path:circle(49.8%);display:block}\n.calligraphy{height:84%;width:21%;display:flex;justify-content:center;align-items:flex-start;gap:2.1cqw;position:relative;padding-top:1.8cqw}\n.calligraphy h2,.verse{writing-mode:vertical-rl;font-family:var(--song);color:#194740}\n.calligraphy h2{font-size:7.6cqw;line-height:1;letter-spacing:1.4cqw;white-space:nowrap}\n.calligraphy i{position:absolute;right:14%;bottom:2.5cqw;font-size:2.7cqw;height:8cqw;width:5cqw;letter-spacing:.15cqw;writing-mode:vertical-rl}\n.verse{font-size:2.75cqw;line-height:1.65;letter-spacing:.42cqw;margin-top:1.5cqw;max-height:47cqw;overflow-wrap:anywhere}\n.catalog{gap:12px;margin:23px 0 12px}\n#stage .catalog button{border:1px solid #dadccf;background:#fffdf8b3;border-radius:12px;padding:8px;flex:1;min-width:0;justify-content:flex-start;gap:10px;font-size:14px;font-weight:600;white-space:nowrap}\n#stage .catalog button[aria-pressed=true]{border-color:#1d6253;color:#144d41;background:#edf2e8;box-shadow:inset 0 0 0 .5px #1d6253}\n.catalog img{width:clamp(34px,4.2cqw,49px);border-radius:100%}\n.catalog svg{margin-left:auto;flex-shrink:0}\n.caption{color:#69786f;font-size:12px;justify-content:space-between}\n#stage .board{background:#fffefa;border:1px solid #e0dfd2;border-radius:20px;box-shadow:0 11px 26px -19px #3039232a;padding:20px 24px 24px}\n.board-top{justify-content:space-between;padding-bottom:13px;border-bottom:1px solid #e7e6dc}\n.board-top h2{font:700 23px/1.4 var(--song);letter-spacing:1px}\n.board-top span{font-size:13px;color:#597468}\n.tag{gap:8px;height:86px}\n.actor{gap:10px!important}\n.actor b{font-size:18px}\n.pet{display:inline-block;width:56px;vertical-align:middle;line-height:1}\n.details{display:flex;gap:8px;align-items:center;flex-wrap:wrap}\n.details strong{font-size:14px;max-width:8em;word-break:break-all}\n.details small{font-size:12px;border-radius:5px;padding:1px 6px;background:#f8ead9;color:#94542b;white-space:nowrap}\n.seat[data-member=\"1\"] small{background:#e6eef7;color:#335f82}\n#stage .dress{margin-left:auto;padding:6px 11px;gap:5px;border:1px solid #c8d8cf;border-radius:20px;font-size:13px;color:#215746;white-space:nowrap;font-weight:600}\n.bubble{display:flex;align-items:center;gap:8px;background:#f5f3ed;padding:13px 10px 13px 17px;border-radius:4px 15px 15px;line-height:1.75;color:#344a42}\n.mine .bubble{background:#eaf3ed;color:#174e42}\n.memo{font-size:14px;overflow-wrap:anywhere;padding-top:9px}\n.memo b{margin-right:7px}\n.waiting{display:flex;align-items:center;justify-content:space-between;color:#4b6a5b;padding:13px;border:1px dashed #bbd0c3;border-radius:12px;margin:18px 0;font-size:14px}\n#stage .listen{margin-left:auto;flex-shrink:0;width:31px;height:33px;color:#5a7769;}\n[data-speaking] .listen{color:var(--terra)!important}\n.actions{gap:16px;margin-top:19px;flex-wrap:wrap}\n#stage .quiet,#stage .fill{color:#296154;font-size:14px;font-weight:600;min-height:33px}\n#stage .fill{margin-top:12px;border-bottom:1px solid #abc8bd}\n#stage .primary{background:var(--green);color:white;padding:10px 16px;border-radius:10px;white-space:nowrap;font-weight:600;font-size:14px}\n.write{border-radius:13px;border:1px solid #cfdbd3;margin-top:17px;padding:5px;background:white;gap:6px}\n#stage .write input{min-width:0;flex:1;border:0;background:none;padding:6px 7px;font-size:14px}\n.answer{border-left:3px solid var(--terra);padding:6px 12px;margin-top:13px;overflow-wrap:anywhere}\n#feedback:not(:empty),.pwInfo:not(:empty){position:fixed;top:auto;bottom:22px;left:50%;transform:translateX(-50%);z-index:20;background:#183c37;color:white;padding:11px 18px;font-size:14px;border-radius:16px;width:max-content;max-width:90vw}\n#wardrobe{width:min(1000px,97vw);overflow:auto;border:0;border-radius:22px;margin:auto;background:#f1f6fc;padding:0 15px 15px;max-width:98vw;max-height:96dvh;overscroll-behavior:contain}\n#wardrobe::backdrop{background:#122c2a80;backdrop-filter:blur(4px)}\n#wardrobe .pwDialog{max-width:94vw}\n.layout.single{display:block;max-width:680px;margin:auto}\n#stage:has(.single) .heading{text-align:center}\n#stage:has(.single) .chapter{justify-content:center}\n.single .pet{width:76px}\n.single .tag{height:112px}\n.single .bubble{font-size:17px}\n@container book (max-width:990px){\n .layout{grid-template-columns:1.1fr 1fr;gap:22px}\n #stage .board{padding:16px}\n .catalog{gap:8px}\n #stage .catalog button{flex-direction:column;justify-content:center;gap:3px;position:relative}\n .catalog svg{position:absolute;top:7px;right:6px;width:14px}\n .tag{height:77px}.details{gap:4px}.pet{width:48px}\n}\n@container book (max-width:775px){\n #stage{padding:0 max(16px,calc((100% - 560px)/2)) 28px}\n #stage .mast{min-height:0;gap:12px;padding:14px 0;flex-wrap:wrap}\n .brand strong{font-size:21px;letter-spacing:1px}\n .seal{width:30px;height:30px;font-size:18px}\n .brand{gap:8px}.layout{grid-template-columns:1fr;gap:19px}\n .heading{padding:22px 0 16px}\n .people{gap:10px}\n .people small{font-size:12px}\n .catalog{margin:15px 0 8px}\n #stage .catalog button{flex-direction:row;gap:6px;padding:5px 3px;font-size:13px}\n .catalog svg{display:none}\n .catalog img{width:28px}.caption{font-size:11px}\n .chapter{font-size:12px}\n .tag{height:76px}.bubble{font-size:14px;padding:10px 8px 10px 13px;gap:4px}\n .board-top{padding-bottom:10px}.board-top h2{font-size:21px}\n .people .switch button{min-width:50px!important;height:30px!important}\n .switch{padding:3px}\n #stage .picker select{width:153px}\n .details strong{max-width:6em}\n .actions{gap:12px}\n}\n@container book (max-width:590px){\n .mast .people{display:contents}\n .mast .switch{order:6;margin-left:auto}\n #stage .people small{margin-left:auto}\n .picker{order:5}\n .brand{min-width:51%}\n .pet{width:46px}\n #stage .actor{gap:5px!important}\n #stage .dress{padding:5px 9px}\n #stage h1{font-size:29px;letter-spacing:1px}\n}\n@container book (max-width:380px){\n .people small{display:none}\n .brand{min-width:65%}\n #stage .round{margin-left:auto}\n .caption{font-size:10px}.details{flex-direction:column;align-items:flex-start}\n .actor b{font-size:16px}\n .catalog img{width:24px}\n #stage .catalog button{font-size:12px}\n #stage .picker select{width:142px}\n #stage .dress svg{display:none}\n #stage .board{padding:12px}\n .single .pet{width:55px}\n}\n@media (max-width:475px){\n #wardrobe{padding:0 6px 6px;width:98vw}\n .pwRoom .pwTab{font-size:11px}\n .pwRoom .pwActions{grid-template-columns:1fr 1.16fr 1.3fr}\n .pwRoom .pwActions button{gap:3px;font-size:13px}\n .pwRoom .pwActions button .pwIcon{width:14px}\n}\n@media(prefers-reduced-motion:reduce){.pwPet *{animation:none!important}}\n\n#tt-agent{padding:10px 0 16px;border-bottom:1px solid var(--line);min-width:0}\n#tt-agent header,#tt-choices{display:flex;align-items:center;gap:8px;flex-wrap:wrap}\n#tt-agent header{font-size:15px;margin-bottom:10px}\n#tt-agent header b{margin-right:auto}\n#tt-agent .quiet{font-size:13px;font-weight:600;min-height:28px;padding:2px 6px}\n#tt-agent .write{margin-top:10px;align-items:flex-end;border:1px solid #8eafa1;padding:8px;box-shadow:0 2px 4px #154c3610}\n#tt-agent .write:focus-within{box-shadow:0 0 0 3px #d6eae3;border-color:var(--green)}\n#tt-input{display:block;min-width:0;width:100%;flex:1;background:transparent;resize:vertical;min-height:54px;max-height:160px;font:16px/1.5 \"Microsoft Yahei\",sans-serif;border:0;outline:0;color:var(--ink);padding:4px}\n#tt-agent .primary{padding:7px 16px;min-height:38px;border-radius:10px;flex-shrink:0;background:#164f47;color:white;font-size:15px}\n#tt-agent .tt-chip{border-radius:18px;border:1px solid #d5e0dc;color:#235447;padding:5px 11px;font-size:13px;background:#f6faf8}\n#tt-feed{max-height:min(28vh,285px);overflow:auto;overscroll-behavior:contain}\n#tt-feed p,#tt-plan p{white-space:pre-wrap;overflow-wrap:anywhere;font:15px/1.6 \"Microsoft Yahei\",sans-serif;padding:9px 13px;border-radius:12px;margin:0 0 10px;width:fit-content;max-width:95%}\n#tt-feed .from-me{background:var(--green);color:white;margin-left:auto;border-bottom-right-radius:2px}\n#tt-feed .from-pal{background:#eaf3ed;border-bottom-left-radius:2px}\n#tt-plan,#tt-pair{background:#fcf4e3;border:1px solid #eee0be;border-radius:10px;padding:12px;overflow-wrap:anywhere;font-size:14px}\n#tt-plan strong,#tt-plan small{display:block;margin-bottom:7px}\n#tt-plan p{background:white}\n#tt-pair{margin:10px 0 0}\n#tt-pair a,#tt-agent header a{color:var(--green);font-size:14px}\n#tt-pair input{border:1px solid #b8c5bd;border-radius:5px;padding:6px;max-width:146px}\n#tt-agent [hidden]{display:none!important}\n:host([data-embedded]) .single .board-top{display:none}\n:host([data-embedded]) .single .tag{height:80px}\n:host([data-embedded]) .single .bubble{font-size:14px}\n:host([data-embedded]) .heading{padding:14px 0}\n:host([data-embedded]) .heading h1{font-size:27px}\n@container book (max-width:740px){\n .layout:has(.canvas) .board{order:-1}\n #tt-agent .tt-chip{padding:5px 9px}\n #tt-choices{gap:5px}\n}\n","controls":{"noodle":{"search":{"title":"搜索菜品","css":"#search-btn","alias":"搜菜|查菜|菜品搜索","check":"#search-area input"},"dish":{"title":"菜名筛选","css":"#search-area input[type=search]","limit":40,"alias":"菜名|搜菜|搜索"},"receipts":{"title":"我的订单","css":"#receipts","alias":"查单|订单","check":""},"ask":{"title":"问问店家","css":"#ask-start","alias":"点单助手|小老手|问店家","check":""},"big":{"title":"切换大字","css":"#big","alias":"放大字体|大字","check":""},"ledger":{"title":"记账备料","css":"#sidebar a[href=\"#ledger\"],#quick a[href=\"#ledger\"]","alias":"账本|备料|流水","check":""},"reviews":{"title":"外卖评价","css":"#sidebar a[href=\"#reviews\"],#quick a[href=\"#reviews\"]","alias":"评价|差评","check":""},"studio":{"title":"宣传工作台","css":"#sidebar a[href=\"#studio\"],#quick a[href=\"#studio\"]","alias":"海报|宣传","check":""},"member":{"title":"街坊复购","css":"#sidebar a[href=\"#members\"],#quick a[href=\"#members\"]","alias":"复购|会员","check":""},"kitchen":{"title":"后厨","css":"#sidebar a[href=\"#kitchen\"],#quick a[href=\"#kitchen\"]","alias":"厨房","check":""},"list":{"title":"订单列表","css":"#sidebar a[href=\"#orders\"],#quick a[href=\"#orders\"]","alias":"新订单","check":""},"prep":{"title":"备菜","css":"#sidebar a[href=\"#prep\"],#quick a[href=\"#prep\"]","alias":"备餐","check":""}}},"online":["noodle"]};
const staticArtRoot=new URL('.',window.document.currentScript.src).pathname
assets.photo=staticArtRoot+assets.photo
assets.pictures=assets.pictures.map(name=>staticArtRoot+name)
const voiceChoices=(()=>{const sounds={
  spark:['小闪','活力少年','再省一点！9 分行不行！','yuan'],
  calm:['青松','沉稳低音','我再加一分，9 分合适吗？','wen'],
  sweet:['小桃','甜软童声','拜托啦，9 分好不好呀～','meng'],
  bright:['小梨','清亮姐姐','咱俩各让一点，9 分怎么样？','qiao']
 }
 const choose=(voice,tone)=>Object.hasOwn(sounds,voice)?voice:({wen:'calm',meng:'sweet',qiao:'bright'})[tone]||'spark'
 ;return {sounds,choose}})();
'use strict'
// 形象分层绘制，底图沿用站内透明头像。搭配只存选项代号。
const PalWear=(()=>{
const photo=assets.photo
const fields=['color','shape','coat','hat','bag','move']
const tabs={set:'套装',persona:'性格',voice:'声音',color:'颜色',shape:'形象',coat:'衣服',hat:'头饰',bag:'挂件',move:'动作'}
const colors={
 sea:['晴空蓝','#86c9ff','#448ce0','#d3efff'],mint:['薄荷绿','#6ce5cd','#25ab97','#c5f6e8'],
 rose:['蜜桃粉','#ffa4c3','#f36893','#ffe2eb'],peach:['杏子橙','#ffc372','#f68a37','#ffebc5'],
 lemon:['奶油黄','#ffdf77','#dfac37','#fff2c2'],lilac:['香芋紫','#bda8ff','#8967de','#ebe3ff'],
 berry:['珊瑚红','#ff9186','#f64a57','#ffdad2'],ink:['雾霾蓝','#87a2c2','#3f5b88','#d8e6f4']
}
const choices={
 color:Object.fromEntries(Object.entries(colors).map(([v,a])=>[v,a[0]])),
 shape:{plain:'江豚',bunny:'小白兔',bear:'小熊',kitten:'奶猫',dino:'小龙',angel:'天使'},
 coat:{plain:'不穿',sailor:'海军衫',hoodie:'连帽衫',overalls:'背带裤',berry:'草莓裙',mandarin:'如意衫'},
 hat:{none:'不戴',crown:'小皇冠',sprout:'小嫩芽',bow:'蝴蝶结',cap:'棒球帽',beret:'贝雷帽',flower:'小雏菊',star:'星星夹'},
 bag:{none:'不挂',camera:'小相机',satchel:'邮差包',shell:'贝壳包',heart:'爱心包',lemon:'柠檬包'},
 move:{float:'轻轻飘',bounce:'蹦蹦跳',nod:'点点头',roll:'转一圈',kiss:'送爱心',sleep:'打瞌睡'}
}
const pack=(...args)=>Object.fromEntries(fields.map((k,i)=>[k,args[i]]))
const sets=[
 ['江城船长',pack('sea','plain','sailor','crown','none','float')],
 ['草莓奶昔',pack('rose','bunny','berry','bow','heart','kiss')],
 ['森系小熊',pack('mint','bear','overalls','sprout','camera','bounce')],
 ['落日旅行',pack('peach','kitten','hoodie','beret','satchel','nod')],
 ['星月天使',pack('lilac','angel','sailor','star','shell','roll')],
 ['如意小龙',pack('lemon','dino','mandarin','flower','lemon','bounce')]
]
const standard=sets[0][1]
const safe=p=>Object.fromEntries(fields.map(k=>[k,Object.hasOwn(choices[k],p?.[k])?p[k]:standard[k]]))
const same=(a,b)=>fields.every(k=>a[k]===b[k])
const iconPaths={
 yuan:'M13 2 4 14h7l-1 8 10-13h-7z',wen:'M12 2 4 5v6q0 7 8 11 8-4 8-11V5zM8 11l3 3 5-6',
 meng:'M12 21C9 18 2 14 2 8a5.5 5.5 0 0 1 10-3 5.5 5.5 0 0 1 10 3c0 6-7 10-10 13z',qiao:'M12 2 2 9l10 13L22 9zM2 9h20M12 2 8 9l4 13 4-13z',
 back:'M14 5l-7 7 7 7', undo:'M9 5 4 10l5 5M4 10h10a6 6 0 0 1 0 12',redo:'M15 5l5 5-5 5m5-5H10a6 6 0 0 0 0 12',
 pen:'m4 16 11-11a3 3 0 0 1 4 4L8 20l-5 1zM13 7l4 4',
 dice:'M5 6q-3 .8-2 4l3 10q.7 2 3 1l11-3q2-.7 1-3L18 5q-.7-3-4-2zM8 10h.2M12 12h.2M16 14h.2',
 check:'m5 12 4 4 10-10', reset:'M4 5v6h6M4 11a8 8 0 1 1 1 6', close:'M6 6l12 12M6 18 18 6',
 shine:'M10 3c0 6 2 9 8 9-6 0-8 3-8 9 0-6-2-9-8-9 6 0 8-3 8-9zM19 3v5m-2.5-2.5h5',
 shirt:'M9 4 3 7l2 5 3-1v9h9v-9l3 1 2-5-6-3q-3 6-7 0z', play:'M7 5l11 7-11 7z',
 right:'M9 5l7 7-7 7',none:'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0M6.5 6.5l11 11'
}
const icon=k=>'<svg class="pwIcon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" aria-hidden="true"><path d="'+iconPaths[k]+'"/></svg>'
const star=(x,y,s,c='#ffdf68')=>'<path transform="translate('+x+' '+y+') scale('+s+')" d="M-2-12Q0-17 2-12L5-6 12-5Q17-4 13 0L8 5 9 12Q10 16 5 14L0 11-6 14Q-10 15-9 11L-8 5-13 0Q-17-4-12-5L-5-6Z" fill="'+c+'"/>'
const heart='<path d="M0-8C-12-27-36-5 0 16 36-5 12-27 0-8" fill="#ff647f"/><path d="M-11-6q1-4 5-3" stroke="#fff" stroke-width="3" stroke-linecap="round"/>'
const pair=p=>p+'<g transform="translate(256 0) scale(-1 1)">'+p+'</g>'
const dot=(x,y,r,c)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>'
const seam=(d,col,w=2)=>'<path d="'+d+'" stroke="'+col+'" fill="none" stroke-width="'+w+'" stroke-linecap="round"/>'
const path=(d,c)=>'<path d="'+d+'" fill="'+c+'"/>'
const gradients={
 gold:['#fff4a8','#ffd339','#ff8a19'],red:['#ff989f','#ff536d','#c82b54'],pink:['#ffd4eb','#ff96c6','#e84a94'],
 blue:['#77cdff','#398aff','#1455c5'],navy:['#5475b8','#294d99','#182f65'],cream:['#fff','#fffbee','#e7cda5'],
 lilac:['#e7d4ff','#b695ff','#815ce2'],green:['#c9ffb1','#55d497','#199f77'],brown:['#ffe6ad','#e69850','#b3612d'],
 aqua:['#ccfff6','#6de9df','#31a0c4'],white:['#fff','#f2f8ff','#b3d0ed']
}
let serial=0
function layer(content,cls){
 if(!content)return ''
 const id='pwG'+(++serial)+'-'
 const defs=Object.keys(gradients).filter(k=>content.includes('~'+k+'~')).map(k=>{
  const [a,b,c]=gradients[k]
  return '<linearGradient id="'+id+k+'" x1="0" x2=".22" y2="1"><stop stop-color="'+a+'"/><stop offset=".54" stop-color="'+b+'"/><stop offset="1" stop-color="'+c+'"/></linearGradient>'
 }).join('')
 return '<svg class="pwLayer '+cls+'" viewBox="0 0 256 288" aria-hidden="true"><defs>'+defs+'</defs>'+content.replace(/~(\w+)~/g,(_,k)=>'url(#'+id+k+')')+'</svg>'
}
const shapes={
 bunny:pair(path('M59 72C-10-25 43-86 79 4L99 55Z','~white~')+path('M65 58C15-20 45-56 68 4L84 51Z','#ffb7d0')),
 bear:pair(dot(54,48,36,'~brown~')+dot(54,48,23,'~cream~')+dot(53,50,16,'#e89481')),
 kitten:pair(path('M34 111Q11 55 31 16Q40 3 99 42Z','~cream~')+path('M39 86Q27 55 40 30Q54 31 83 52Z','#ffacb0')),
 dino:pair(path('M54 82Q29 19 39 3C47-11 49 17 61 19Q76-10 79 7L75 41 93 58Z','~gold~')+seam('M45 10l4 20','#fff3b1',5)),
 angel:pair(path('M64 158C35 143 5 136-9 108Q-28 109-11 143Q-36 146-8 169Q-16 181 29 194L63 191Z','~white~')+seam('M-9 144Q2 153 18 154M-7 169L11 173','#acbfe5',3))
}
const details={
 kitten:pair(seam('M19 131l26 7M15 147l29-1M23 162l22-8','#775358',3)),
 dino:pair(path('M27 107Q-5 30 55 64L71 85Z','~green~')+path('M29 90Q12 48 53 73Z','#caff9f')),
 bear:pair(dot(39,138,4,'#fff9ce')+dot(52,142,3,'#fff9ce')),
 angel:'<ellipse cx="129" cy="5" rx="60" ry="13" fill="none" stroke="#ffe375" stroke-width="7"/>'
}
const bib='M47 164Q128 192 209 164Q224 194 202 225Q180 258 128 260Q76 258 54 225Q32 194 47 164Z'
const coats={
 sailor:path(bib,'~white~')+path('M43 166Q128 194 213 166Q215 208 129 228Q42 207 43 166','~navy~')+
  seam('M47 175Q61 202 128 221Q194 202 209 175','#fff',3)+path('M74 174L128 214 183 174Q128 190 74 174','#fff')+
  path('M124 213Q99 224 98 246L122 239 130 222 134 253 155 246Q149 225 133 212','~red~')+dot(128,214,11,'~gold~')+star(129,213,.43,'#fffef0'),
 hoodie:path(bib,'~lilac~')+path('M47 161Q75 183 117 181Q162 186 208 161Q235 187 198 201Q128 221 58 201Q21 184 47 161','~lilac~')+
  seam('M61 189Q129 213 196 189','#f1e7ff',4)+pair(seam('M97 201L95 226','#fff',4)+dot(95,227,4,'#fff'))+
  path('M90 251L105 228H151L166 251Q128 269 90 251','~lilac~')+star(128,229,.76),
 overalls:path(bib,'~cream~')+pair(path('M52 167L72 171 102 216 72 218Z','~blue~'))+
  path('M48 204Q129 213 208 204Q193 263 128 263Q63 263 48 204','~blue~')+pair(dot(79,211,8,'~gold~')+dot(77,208,2,'white'))+
  path('M103 220H153Q157 251 128 250Q100 250 103 220','~blue~')+seam('M104 222Q102 245 128 246Q154 245 152 222','#a4deff',2)+star(128,231,.59),
 berry:path(bib,'~pink~')+pair(path('M48 168Q87 180 128 180Q130 219 84 204T48 168','~white~'))+
  path('M57 208Q128 221 199 208L224 247Q221 264 201 254Q180 270 157 259Q129 275 104 259Q75 271 55 254Q32 264 32 247Z','~pink~')+
  seam('M53 210Q128 227 203 210','#e14478',7)+[64,95,128,161,192].map((x,i)=>dot(x,i===2?246:i===0||i===4?232:241,5,'#fff5ed')).join('')+'<g transform="translate(128 203) scale(.8)">'+heart+'</g>',
 mandarin:path(bib,'~red~')+path('M46 162Q130 185 210 162L212 181Q128 213 44 181Z','~gold~')+
 seam('M129 186V257','#ffda7c',4)+[199,222,244].map(y=>seam('M110 '+y+'h36','#ffdc78',5)+dot(128,y,6,'~gold~')).join('')+
 pair(seam('M51 211q4-18 17-11t-3 13q10 6 17-4','#ffcb5c',3))
}
const hats={
 crown:path('M87 7L110 22 128-7 148 22 171 7 161 51Q129 62 94 51Z','~gold~')+seam('M96 45Q129 56 160 45','#fff6a2',5)+dot(87,7,6,'~gold~')+dot(171,7,6,'~gold~')+dot(128,-6,6,'~gold~')+path('M128 17L138 30 128 43 118 30Z','~red~'),
 sprout:seam('M128 40Q125 13 141-1','#29974e',9)+path('M127 20Q85 22 84-16Q124-16 127 20M131 10Q132-27 178-24Q177 7 131 10','~green~')+seam('M92-8L120 12M164-17L140 1','#d1ff8a',3),
 bow:'<g transform="translate(70 48) rotate(-23)">'+path('M-5-4Q-64-73-57 14Q-53 48-6 12M5-4Q64-73 57 14Q53 48 6 12','~red~')+seam('M-46-10Q-43-24-26-12M28-13Q45-23 45-6','#ffd5d9',6)+dot(0,1,16,'~red~')+dot(-4,-5,4,'#ffdedf')+'</g>',
 cap:'<g transform="rotate(10 130 39)">'+path('M47 70Q50-3 130 0Q199 1 207 70Z','~gold~')+seam('M128 3Q152 14 150 56','#fff3b5',3)+path('M49 66Q145 33 231 61Q254 83 222 87Q126 56 49 75Z','~brown~')+dot(129,0,8,'~brown~')+star(114,31,1,'#fff')+'</g>',
 beret:'<g transform="rotate(-15 115 38)">'+seam('M117 12L103-9','#834431',9)+path('M39 52C-18-22 237-26 211 48Q194 85 39 52','~red~')+path('M37 45Q105 67 204 45L193 66Q102 85 48 63','~red~')+star(77,53,.81)+'</g>',
 flower:Array.from({length:7},(_,i)=>'<ellipse cx="193" cy="21" rx="12" ry="23" transform="rotate('+i*360/7+' 193 48)" fill="~white~"/>').join('')+dot(193,48,18,'~gold~')+dot(188,41,4,'#fff'),
 star:'<g transform="rotate(-18 66 64)">'+seam('M35 69h65','#9468ed',13)+star(51,58,1.81,'~gold~')+star(93,56,1.1,'~gold~')+'</g>'
}
const bags={
 camera:'<rect x="-32" y="-19" width="64" height="43" rx="10" fill="~navy~"/><path d="M-30-13H30V-4H-30" fill="#d4e4ff"/>'+dot(1,1,19,'~white~')+dot(1,1,14,'~blue~')+dot(1,1,10,'#173862')+dot(-3,-3,4,'white')+dot(22,-12,4,'#ff7688'),
 satchel:'<rect x="-33" y="-23" width="66" height="50" rx="12" fill="~brown~"/>'+path('M-34-21Q0-29 34-21V-5Q0 24-34-5Z','~gold~')+dot(0,4,7,'~cream~'),
 shell:path('M-13 23Q-50 1-27-12Q-28-25-10-21Q0-36 12-20Q30-25 28-11Q48 1 13 23Z','~pink~')+seam('M-25-9L-8 17M-9-20L-2 16M11-19L5 17M26-7L10 17','#fff5ee',3)+dot(0,19,8,'~white~'),
 heart:'<g transform="scale(1.7)">'+heart+'</g>',
 lemon:dot(0,0,29,'~gold~')+dot(0,0,21,'#fff9d8')+dot(0,0,18,'#ffcb3e')+seam('M-17 0H17M0-17V17M-12-12L12 12M12-12L-12 12','#fff8dc',2)+path('M0-23Q4-47 27-34Q18-14 0-23','~green~')
}
function costume(data){
 const p=safe(data),[,light,dark]=colors[p.color]
 const coat=coats[p.coat]||'',bag=bags[p.bag],hat=hats[p.hat]
 const strap=bag?seam('M61 167Q101 213 172 217','#724539',7)+seam('M61 166Q101 212 172 216','#ffd796',3):''
 const front=(details[p.shape]||'')+coat+strap
 return '<span class="pwPet pw-'+p.move+' pw-'+p.shape+'" aria-hidden="true" data-pw-css="--pwLight:'+light+';--pwDark:'+dark+'">'+
  '<span class="pwPose">'+layer(shapes[p.shape],'pwBehind')+
  '<span class="pwSkin"><img src="'+photo+'" alt="" draggable="false">'+(p.color==='sea'?'':'<i></i>')+'</span>'+
  '<i class="pwLid pLeft"></i><i class="pwLid pRight"></i><i class="pvFace" aria-hidden="true"><i></i></i>'+
  layer(front,'pwClothes')+layer(hat,'pwHat')+layer(bag?'<g transform="translate(176 224) rotate(-10)">'+bag+'</g>':'','pwBag')+
  '</span>'+(p.move==='kiss'?'<i class="pwLove">♥</i>':p.move==='sleep'?'<i class="pwZ">Z</i>':'')+'</span>'
}
const html=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const button=(k,label,cls,body,more='')=>'<button type="button" class="'+cls+'" data-w="'+k+'" aria-label="'+label+'" '+more+'>'+body+'</button>'
const eq=(a,b)=>a.voice===b.voice&&a.name===b.name&&a.persona===b.persona&&a.style===b.style&&same(a,b)
const traits={
 yuan:['元气','来啦！一起想个好点子！','#ffedd1','蹦蹦跳跳'],
 wen:['稳重','我们先把细节理清楚。','#ddecff','有条有理'],
 meng:['软萌','一起想一想，好不好呀～','#ffe2ed','歪头撒娇'],
 qiao:['机灵','换个角度试试？','#e5dcff','眨眼出招']
}
const toneOf=p=>{
 if(p?.persona!=='self')return Object.hasOwn(traits,p?.persona)?p.persona:'yuan'
 const t=p.style||''
 return /精明|机灵|算账|算盘|聪明|砍价|狡黠|俏皮/.test(t)?'qiao':/[！!]|活泼|热情|元气|兴奋|话多|开朗|冲/.test(t)?'yuan':/可爱|软|萌|撒娇|～|~|嘿嘿|温柔|害羞/.test(t)?'meng':'wen'
}
const toneLabel=key=>traits[key]?.[0]||'元气'
function badge(key){
 const tone=Object.hasOwn(traits,key)?key:'yuan'
 return '<span class="ptBadge pt-'+tone+'">'+icon(tone)+toneLabel(tone)+'</span>'
}
function toneTiles(p){
 return '<div class="pwGrid grid-persona" role="group" aria-label="性格">'+['yuan','wen','meng','self'].map(k=>{
  const self=k==='self',key=self?'qiao':k,chosen=p.persona===k
  const label=self?'自己写':traits[k][0],desc=self?(p.style||'写一句性格'):traits[k][3]
  return button('tone:'+k,label,'pwCell ptCell pt-'+key,'<span class="ptEmblem">'+icon(self?'pen':k)+'</span><b>'+label+'</b><small>'+html(desc)+'</small>'+(chosen?'<i>'+icon('check')+'</i>':''),'data-pw-css="--pwTile:'+traits[key][2]+'" aria-pressed="'+chosen+'"')
 }).join('')+'</div>'
}
let ui=null
function banner(p){
 return '<button type="button" class="pwBanner" data-p="go:palDress"><span class="pwMini">'+costume(p?.outfit||standard)+'</span><span><b>'+html(p?.name||'我的豚豚')+'</b><small>'+toneLabel(toneOf(p))+' · 取名和装扮</small></span><strong>去装扮 '+icon('right')+'</strong></button>'
}
function tiny(outfit,size=36){
 return '<span class="palFace pwTiny" data-pw-css="--pwSize:'+size+'px">'+costume(outfit)+'</span>'
}
function decor(){
 return '<span class="pwCloud pwC1"></span><span class="pwCloud pwC2"></span><span class="pwWave"></span>'+
 '<span class="pwPod"><i></i></span>'+[[12,52,15],[24,32,8],[77,27,17],[83,60,8],[67,14,7],[20,68,8],[75,75,11],[32,12,10]].map(([x,y,d],j)=>'<i class="pwDeco '+(j%3?'pwGlint':'pwFloat')+'" data-pw-css="left:'+x+'%;top:'+y+'%;width:'+d+'px;animation-delay:-'+j*.57+'s"></i>').join('')
}
function sample(tab,key,p){
 if(tab==='color')return '<i class="pwOrb" data-pw-css="--a:'+colors[key][1]+';--b:'+colors[key][2]+'"></i>'
 if((tab==='coat'&&key==='plain')||key==='none')return icon('none')
 if(tab==='hat'||tab==='bag'||tab==='coat'){
  const img=tab==='hat'?hats[key]:tab==='bag'?bags[key]:coats[key]
  const [x,y,s]=tab==='hat'?({bow:[70,48,1.52],sprout:[128,10,1.84],flower:[193,48,1.8],cap:[140,40,1.03],beret:[125,33,1.1],star:[64,57,1.9],crown:[128,26,1.92]}[key]):tab==='bag'?[0,0,2.52]:[128,210,1.12]
  return '<span class="pwDetail">'+layer('<g transform="translate(128 144) scale('+s+') translate('+-x+' '+-y+')">'+img+'</g>','pwItem')+'</span>'
 }
 return costume(p)
}
function voiceTiles(p){
 const current=PalCast.choose(p.voice,toneOf(p))
 return '<div class="pwGrid grid-persona pvGrid" role="group" aria-label="试听声音">'+Object.entries(PalCast.sounds).map(([v,[name,desc,,tone]])=>{
  const selected=v===current
  return button('voice:'+v,'试听'+name,'pwCell ptCell pt-'+tone,'<span class="ptEmblem">'+icon('play')+'</span><b>'+name+'</b><small>'+desc+'</small>'+(selected?'<i>'+icon('check')+'</i>':''),'aria-pressed="'+selected+'"')
 }).join('')+'</div>'
}
function selector(){
 const {draft:p,tab}=ui,set=tab==='set'
 const nav=Object.entries(tabs).map(([k,label])=>button('tab:'+k,label,'pwTab',label,'aria-pressed="'+(k===tab)+'"')).join('')
 const bar='<div class="pwTabs" role="group" aria-label="装扮分类">'+nav+'</div>'
 if(tab==='persona')return bar+toneTiles(p)
 if(tab==='voice')return bar+voiceTiles(p)
 const items=set?sets.map(([label,look],i)=>[String(i),label,look]):Object.entries(choices[tab]).map(([key,label])=>[key,label,{...p,[tab]:key}])
 const cells=items.map(([key,label,look],i)=>{
  const chosen=set?same(look,p):p[tab]===key
  const shade=colors[look.color][3]
  const bg=tab==='set'||tab==='color'?shade:['#e4f2ff','#ffefdc','#ffe6f0','#e3f7ef','#ebe5ff','#fff3d3'][i%6]
  return button('pick:'+key,label,'pwCell','<span class="pwModel">'+sample(tab,key,look)+'</span><span>'+label+'</span>'+(chosen?'<i>'+icon('check')+'</i>':''),'data-pw-css="--pwTile:'+bg+'" aria-pressed="'+chosen+'"')
 }).join('')
 return bar+'<div class="pwGrid grid-'+tab+'" role="group" aria-label="'+tabs[tab]+'">'+cells+'</div>'
}
function styleFor(p){
 const [,a,b,c]=colors[p.color]
 return '--pwAccent:'+a+';--pwDeep:'+b+';--pwSoft:'+c
}
function stage(){
 const {draft:p,tab}=ui,tone=toneOf(p),voice=tab==='voice',preview=tab==='persona'||voice,v=PalCast.choose(p.voice,tone)
 const wardrobe=sets.find(([,q])=>same(p,q))?.[0]||'自由搭配'
 return '<div class="pwStudio pt-'+tone+(preview?' ptTry':'')+'" data-pw-css="'+styleFor(p)+'">'+decor()+
 (preview?'<div class="ptSpeech" aria-live="polite">'+(voice?'<span class="pvBars" aria-hidden="true"><i></i><i></i><i></i><i></i></span>'+html(PalCast.sounds[v][2]):html(traits[tone][1]))+'</div>':
 '<div class="pwCaption">'+icon('shine')+wardrobe+'</div>'+button('reset','还原装扮','pwReset',icon('reset')+'还原'))+
 button('act',voice?'再听一次':preview?'再演一次':'播放动作','pwStar',costume(p))+
 '<div class="ptIdentity">'+button('name','给豚豚取名','pwName','<b>'+html(p.name||'豚豚')+'</b>'+icon('pen'))+
 (voice?button('voice:auto','跟随性格','ptLabel pvAuto','<span class="ptBadge pt-'+tone+'">'+(p.voice==='auto'?icon('check'):icon(tone))+'跟随性格</span>','aria-pressed="'+(p.voice==='auto')+'"'):button('showTone',toneLabel(tone)+'性格','ptLabel',badge(tone)))+'</div></div>'
}
function sheet(){
 const {past,future,draft,stored,busy}=ui
 const saved=stored&&eq(stored,draft)
 return '<header class="pwTop">'+button('back','返回','pwCircle',icon('back'))+
 '<h1>豚豚衣橱</h1><div>'+button('undo','撤销','pwCircle',icon('undo'),past.length?'':'disabled')+button('redo','重做','pwCircle',icon('redo'),future.length?'':'disabled')+'</div></header>'+
 '<div class="pwMain">'+stage()+'<section class="pwShelf">'+selector()+
 '<footer class="pwActions">'+button('random','换一套','pwRandom',icon('dice')+'换一套')+
 button('practice','试说一句','pwRandom ptPractice',icon('play')+'试说一句')+
 button('save','保存装扮','pwSave',icon('check')+(busy?'保存中':saved?'已保存':ui.callbacks.local?'本机保存':'保存装扮'),busy||saved?'disabled':'')+'</footer></section></div>'+
 '<dialog class="pwDialog"><div class="pwModal"></div></dialog><dialog class="ptShow" aria-label="砍价试演"></dialog><div class="pwInfo" role="status"></div>'
}
const find=()=>document.getElementById('pwRoom')
function page(profile,owner,callbacks){
 if(!ui||ui.owner!==owner||!find()){
  const draft={...safe(profile?.outfit),voice:profile?.voice||'auto',persona:profile?.persona||'yuan',style:profile?.style||'',name:profile?.name||'豚豚'}
  if(callbacks.initial)Object.assign(draft,callbacks.initial)
  ui={draft,base:draft,stored:profile?.outfit?draft:null,owner,callbacks,past:[],future:[],tab:callbacks.firstTab||'set',busy:false}
 }
 return '<section id="pwRoom" class="pwRoom">'+sheet()+'</section>'
}
function draw(){
 const area=find()
 if(!area)return
 const active=document.activeElement,focus=active?.matches('[data-w]')&&active.matches(':focus-visible')?active.dataset.w:null
 const before=area.querySelector('.pwStudio')
 const stamp=JSON.stringify([ui.draft,ui.tab==='persona'||ui.tab==='voice'?ui.tab:''])
 const keep=before?.dataset.pose===stamp
 area.innerHTML=sheet()
 const next=area.querySelector('.pwStudio')
 if(keep)next.replaceWith(before)
 else next.dataset.pose=stamp
 if(focus)area.querySelector('[data-w="'+focus+'"]')?.focus({preventScroll:true})
}
function notify(text){
 const el=find()?.querySelector('.pwInfo')
 if(!el)return
 el.textContent=text
 setTimeout(()=>{if(el.isConnected&&el.textContent===text)el.textContent=''},2600)
}
function set(next){
 if(eq(next,ui.draft))return
 ui.past.push(ui.draft);if(ui.past.length>64)ui.past.shift()
 ui.future=[];ui.draft=next;draw()
}
function modal(rename){
 const pop=find().querySelector('dialog')
 pop.querySelector('.pwModal').innerHTML='<h2>'+(rename?'给豚豚取名':'放弃这次修改？')+'</h2>'+
 (rename?'<label>豚豚名字 <small>同桌可见</small><input type="text" autocomplete="off" maxlength="8" value="'+html(ui.draft.name)+'" placeholder="最多 8 个字" /></label><small role="alert"></small>':'')+
 '<div>'+button('cancel','取消','pwRandom','取消')+button(rename?'apply':'leave',rename?'确定':'放弃','pwSave',rename?'确定':'放弃')+'</div>'
 pop.showModal()
 if(rename)pop.querySelector('input').select()
}
function styleModal(){
 const pop=find().querySelector('dialog')
 pop.querySelector('.pwModal').innerHTML='<h2>自己写性格</h2><label>说话风格 <small>最多 40 字</small>'+
  '<textarea id="palStyle" rows="3" maxlength="40" placeholder="例：像老朋友，爱开玩笑，说话很机灵">'+html(ui.draft.style)+'</textarea></label><small role="alert"></small><div>'+
  button('cancel','取消','pwRandom','取消')+button('applyStyle','试试看','pwSave','试试看')+'</div>'
 pop.showModal();pop.querySelector('textarea').focus()
}
function confirmName(){
 const pop=find().querySelector('dialog'),name=pop.querySelector('input').value.trim()
 if(!/^[\p{L}\p{N}· ]{1,8}$/u.test(name)||/\d{5}/.test(name)){
  pop.querySelector('[role=alert]').textContent='用一到八个字，不填联系方式';return
 }
 pop.close();set({...ui.draft,name})
}
function mix(){
 const draft={...ui.draft}
 for(const k of fields){
  const pool=Object.keys(choices[k]).filter(x=>x!==draft[k])
  draft[k]=pool[Math.floor(Math.random()*pool.length)]
 }
 set(draft)
}
// 试演只用虚构角色、本地草稿和固定示例价。复用圆桌渲染，不接派单或确认。
function practice(draft){ audition(draft,notify) }
async function handle(cmd){
 if(!ui||ui.busy)return
 const [action,v]=cmd.split(':'),{tab,draft,past,future,callbacks}=ui
 switch(action){
 case 'practice':practice(draft);break
 case 'done':case 'advance':case 'pause':ui.rehearse?.(action);break
 case 'back':if(eq(draft,ui.base))callbacks.back();else modal(false);break
 case 'leave':find().querySelector('dialog').close();callbacks.back();break
 case 'cancel':find().querySelector('dialog').close();break
 case 'tab':if(Object.hasOwn(tabs,v)){PalCast.stop();ui.tab=v;draw()}break
 case 'name':modal(true);break
 case 'showTone':ui.tab='persona';draw();break
 case 'voice':
  if(v==='auto'||Object.hasOwn(PalCast.sounds,v)){
   if(draft.voice!==v)set({...draft,voice:v})
   PalCast.sample(PalCast.choose(v,toneOf(draft)))
  }
  break
 case 'tone':
  if(v==='self')styleModal()
  else if(draft.persona===v)handle('act')
  else set({...draft,persona:v})
  break
 case 'applyStyle':{
  const pop=find().querySelector('dialog'),style=pop.querySelector('textarea').value.trim()
  if(!style||/\d{5}|@/.test(style)){pop.querySelector('[role=alert]').textContent='写一句性格，不填联系方式';return}
  pop.close();set({...draft,persona:'self',style});break
 }
 case 'apply':confirmName();break
 case 'reset':set({...draft,...standard});break
 case 'random':mix();break
 case 'pick':{
  const next=tab==='set'?{...draft,...sets[+v][1]}:{...draft,[tab]:v}
  if(eq(next,draft))handle('act');else set(next)
  break
 }
 case 'undo':if(past.length){future.push(draft);ui.draft=past.pop();draw()}break
 case 'redo':if(future.length){past.push(draft);ui.draft=future.pop();draw()}break
 case 'act':{
  if(tab==='voice')PalCast.sample(PalCast.choose(draft.voice,toneOf(draft)))
  const actor=find().querySelector('.pwStar')
  actor.innerHTML=costume(draft)
  const pose=actor.querySelector('.pwPose')
  pose.classList.add('pwEncore')
  break
 }
 case 'save':{
  if(draft.persona==='self'&&!draft.style.trim()){styleModal();return}
  const session=ui
  ui.busy=true;draw()
  try{
   await callbacks.save(draft.name,safe(draft),draft.persona,draft.style,draft.voice)
   if(session!==ui||!find())return
   ui.stored=draft;ui.base=draft;ui.busy=false;draw()
   notify(callbacks.local?'已保存在本机':'装扮已保存')
  }catch(e){
   if(session!==ui||!find())return
   ui.busy=false;draw();notify(e.message||'保存失败，请重试')
  }
 }
 }
}
document.addEventListener('click',e=>{
 const target=e.target.closest('#pwRoom button[data-w]')
 if(target&&!target.disabled)handle(target.dataset.w)
})
document.addEventListener('keydown',e=>{
 if(e.key==='Enter'&&!e.isComposing&&e.target.matches('#pwRoom dialog input')){e.preventDefault();confirmName()}
})
return {page,costume,banner,tiny,badge,toneOf,toneLabel,safe,sets,reset:()=>{ui=null}}
})()

// 此处与衣橱运行在同一个组件中。对话、连接和未确认的动作只留在当前窗口。
function makeAssistant(){
 let log=[],pending=null,revision=0,running=null,question='',lastSession='',link='',linked='',followUp=false
 let shop,pendingShop=null
 const shopMode=()=>here()==='noodle'&&publicSite
 const here=()=>product().id
 const session=()=>[here(),owner(),bridge.sessionVersion?.()||0,window.__ttPeople?.()?.key||''].join('|')
 const defs=()=>assets.controls[here()]||{}
 const field=k=>defs()[k]?.limit
 const who=()=>here()==='peace'||!assets.online.includes(here())||bridge.offline?.()
 const panel=()=>el('#tt-agent')
 const clean=s=>s.trim().replace(/\s+/g,' ')
 function requestedText(value){
   const text=value.trim(),end=({'「':'」','“':'”','『':'』','‘':'’','"':'"',"'":"'"})[text[0]]
   if(!end)return text
   const span=text.replace(/[\s。！？!?，,、；;.]+$/u,'')
   if(span.length<2||!span.endsWith(end))return text
   return span.slice(1,-1).trim()
 }
 const hasPrivate=s=>/\d{7,}|[^\s]+@[a-z\d.-]+\.[a-z]+|(?:密码|验证码|配对码|密钥|银行卡|身份证|令牌|授权码)\s*[是为：:=]?\s*[\da-z]+|(?:bearer\s+|sk-)[a-z0-9_-]{10,}/i.test(s)
 const visible=n=>!!n?.isConnected&&!n.disabled&&!n.matches(':disabled')&&!n.closest('[hidden],[inert],[aria-hidden=true]')&&!!n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden'
 function target(k){
   const t=defs()[k]
   if(!t)return null
   if(standalone)return desk()&&['red','river','tea'].includes(k)?el('[data-action="art'+['red','river','tea'].indexOf(k)+'"]'):null
   if(t.hash)return (doc.querySelector('#ttBuddy')||doc.querySelector('#words'))&&here()==='youth'?doc.documentElement:null
   const candidates=[...doc.querySelectorAll(t.css)]
   for(const n of candidates){
     if(!visible(n)&&!(k==='motto'&&here()==='street'&&n.closest('details:not([open])')&&!n.disabled))continue
     if(n.matches('a')&&(!n.getAttribute('href')?.startsWith('#')||n.hasAttribute('download')||n.target))continue
     if(n.matches('button')&&n.form&&n.type==='submit')continue
     if(t.caption&&clean(n.getAttribute('aria-label')||n.innerText).replace(/[\s\d]+$/,'')!==t.caption)continue
     if(t.limit&&(!n.matches('textarea,input[type=text],input[type=search],input:not([type])')||n.readOnly||/password|one-time-code|credit-card|tel|e?mail|username|address/i.test([n.autocomplete,n.name,n.id].join(' '))))continue
     return n
   }
   return null
 }
 const available=()=>Object.keys(defs()).filter(k=>target(k))
 function coverage(){
   if(here()!=='cafe')return
   const k=['editneed','viewtotals'].map(a=>doc.querySelector('button.kpi-card[data-do="'+a+'"] .kpi-val'))
   if(k.every(el=>visible(el)&&/^\d{1,4}$/.test(el.textContent.trim())))return k.map(el=>Number(el.textContent))
 }
 const count=()=>coverage()?.join('/')||''
 function menuPrice(q){
   if(here()!=='noodle'||!/(?:价格|多少钱|价钱|几块|多贵|便宜|多少元|要多少|卖多少|菜单上有什么|有哪些菜)/.test(q))return
   const meals=[]
   for(const node of doc.querySelectorAll('article.meal')){
     if(!visible(node))continue
     const name=node.querySelector('.meal-title')?.textContent?.trim()
     const text=node.querySelector('.meal-end .price')?.textContent?.trim()
     const m=/[¥￥]\s*(\d{1,4}(?:\.\d{1,2})?)/.exec(text||'')
     if(name&&m&&!hasPrivate(name)&&name.length<=32)meals.push({name,price:Number(m[1]),sold:node.classList.contains('sold')})
   }
   const picked=meals.filter(x=>q.includes(x.name))
   const cheapest=meals.filter(x=>!x.sold).sort((a,b)=>a.price-b.price).slice(0,3)
   const show=picked.length?picked:q.includes('便宜')?cheapest:/(?:菜单|有哪些菜|菜品价格)/.test(q)?meals.slice(0,8):[]
   if(show.length)return '当前菜单里，'+show.map(x=>x.name+' '+x.price+' 元'+(x.sold?'（已售罄）':'')).join('，')+'。加料和规格另算。'
 }
 const pageStamp=()=>[session(),order,location.pathname,location.hash,count(),desk()?work:''].join('|')
 const lineFor=k=>defs()[k].title
 function recap(){
   const stats=coverage()
   if(stats)return '当前需要 '+stats[0]+' 个岗位，已排 '+stats[1]+' 个，'+(stats[0]===stats[1]?'没有缺口。':'还有 '+Math.max(0,stats[0]-stats[1])+' 个待补。')
   const keys=available()
   if(!keys.length)return assets.topics[order][2]+' '+assets.topics[order][3]
   return '我现在可以帮你'+keys.map(k=>(field(k)?'填写':'')+'「'+lineFor(k)+'」').join('、')+'。'
 }
 const make=(tag,txt,c)=>{const n=doc.createElement(tag);if(txt)n.textContent=txt;if(c)n.className=c;return n}
 const uiButton=(s,fn,c='quiet')=>{const b=make('button',s,c);b.type='button';b.onclick=fn;return b}
 const close=()=>bridge.close?.()
 function stopJob(){
   revision++;running?.abort();running=null;pending=null;pendingShop=null
 }
 function clear(all=false){
   stopJob();log=[];question='';followUp=false
   shop?.clear()
   if(all){
     if(publicSite&&link)request('leave',{},AbortSignal.timeout(3500)).catch(()=>{})
     link='';linked=''
   }
 }
 function syncIdentity(){
   const key=session()
   if(lastSession!==key){clear(true);lastSession=key}
 }
 function message(s,mine=false){
   log.push({s,mine})
   log=log.slice(-10)
 }
 function invalidate(){
   stopJob()
   const p=panel()
   if(p)paint()
 }
 function paint(){
   const p=panel()
   if(!p)return
   const feed=el('#tt-feed'),bar=el('#tt-choices'),input=el('#tt-input'),status=el('#tt-status')
   feed.replaceChildren()
   for(const m of log)feed.append(make('p',m.s,m.mine?'from-me':'from-pal'))
   if(running)feed.append(make('p','豚豚在想…','from-pal'))
   const wrap=el('#tt-plan')
   wrap.replaceChildren()
   if(pending){
     wrap.append(make('strong',pending.steps.map(k=>(field(k)?'填入':'')+lineFor(k)).join(' → ')))
     if(pending.draft)wrap.append(make('p',pending.draft))
     if(pending.inputs.some(x=>x.value))wrap.append(make('small','将替换当前文字'))
     wrap.append(uiButton(pending.draft?'确认填入':'帮我操作',execute,'primary'),uiButton('取消',()=>{pending=null;message('已取消。');paint()}))
   }
   if(pendingShop){
     const action=pendingShop
     wrap.append(uiButton(action.title,async()=>{
       if(action!==pendingShop)return
       pendingShop=null
       if(action.stamp!==pageStamp()){message('页面已变化，请重新提问。');paint();return}
       close()
       try{await action.run()}catch(error){info(error.message||'请重新打开记账页。')}
     },'primary'),uiButton('取消',()=>{pendingShop=null;message('已取消，尚未入账。');paint()}))
   }
   wrap.hidden=!pending&&!pendingShop
   status.textContent=who()?'本机操作':linked==='yes'?'已连 Codex':linked==='off'?'连接电脑':publicSite?'连接电脑':'本人连接'
   status.hidden=who()||shopMode()
   el('#tt-clear').hidden=!(log.length||question)
   el('#tt-send').textContent=running?'停止':'发送'
   input.value=question
   input.readOnly=!!running
   bar.replaceChildren()
   if(!running&&!pending&&!pendingShop){
     const keys=available()
     const first=keys.find(k=>field(k))
     const picks=keys.filter(k=>!field(k)).slice(0,first?1:2)
     bar.append(uiButton(coverage()?'查缺口':'能做什么',()=>submit(coverage()?'还差几个岗位？':'现在能做什么？'),'tt-chip'))
     if(first)bar.append(uiButton('填'+lineFor(first).slice(0,5),()=>{
       input.value=question='把'+lineFor(first)+'填为：';input.focus()
     },'tt-chip'))
     for(const k of picks)bar.append(uiButton(lineFor(k),()=>submit('打开'+lineFor(k),k),'tt-chip'))
   }
   feed.hidden=!feed.childElementCount
   feed.scrollTop=feed.scrollHeight
 }
 function preview(steps,draft='',reply){
   if(reply)message(reply)
   if(steps.length){
     if(steps.length>3||steps.some((k,i)=>!Object.hasOwn(defs(),k)||!target(k)||field(k)&&i!==steps.length-1))throw Error('页面已变化，请重新提问。')
     const end=steps.at(-1)
     if(field(end)){
       const f=target(end)
       const max=Math.min(field(end),f.maxLength>=0?f.maxLength:Infinity)
       if(!draft||draft.length>max||hasPrivate(draft)){message('请将文字控制在 '+max+' 字内，并去掉私人信息。');paint();return}
     }else if(draft)throw Error('请核对要填写的栏目。')
     pending={steps,draft,stamp:pageStamp(),inputs:steps.filter(k=>field(k)).map(k=>({k,node:target(k),value:target(k).value}))}
   }
   paint()
 }
 async function execute(){
   const plan=pending
   if(!plan)return
   pending=null
   const stale=()=>{message('页面或内容有变化，请重新提问。');paint()}
   if(plan.stamp!==pageStamp()||plan.inputs.some(x=>x.node!==target(x.k)||x.node.value!==x.value))return stale()
   const ver=++revision,key=session()
   const done=[]
   try{
     for(const k of plan.steps){
       if(key!==session()||revision!==ver)return
       const n=target(k),t=defs()[k]
       if(!n)throw Error()
       if(t.limit){
         if(plan.inputs.some(x=>x.node!==n||x.value!==n.value))throw Error()
         const details=n.closest('details:not([open])')
         if(details)details.open=true
         if(!visible(n))throw Error()
         const proto=n.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype
         Object.getOwnPropertyDescriptor(proto,'value').set.call(n,plan.draft)
         n.dispatchEvent(new Event('input',{bubbles:true}))
         await new Promise(r=>setTimeout(r,80))
         if(target(k)?.value!==plan.draft)throw Error()
         done.push('已填入'+t.title+'，尚未提交')
       }else{
         const hash=t.hash||n.getAttribute('href')
         if(t.hash)location.hash=t.hash
         else if(!(t.check&&visible(doc.querySelector(t.check)))&&!(here()==='cafe'&&n.getAttribute('aria-pressed')==='true')&&n.getAttribute('aria-current')!=='page')n.click()
         await new Promise(r=>setTimeout(r,210))
         if(hash&&location.hash!==hash||t.check&&!visible(doc.querySelector(t.check)))throw Error()
         done.push('已选择'+t.title)
       }
     }
     if(key!==session()||revision!==ver)return
     message(done.join('，')+'。')
     paint()
     if(!standalone){followUp=true;close()}
     const f=plan.inputs.at(-1)?.node
     if(f?.isConnected){f.scrollIntoView({block:'center'});f.focus({preventScroll:true})}
   }catch{message((done.length?done.join('，')+'。':'')+'剩余操作未完成，请核对当前页面。');paint()}
 }
 function native(q,forced){
   const keys=available()
   if(forced&&keys.includes(forced))return {steps:[forced]}
   const price=menuPrice(q)
   if(price)return {reply:price}
   if(/^(?:你|你现在|现在|这里|这页|当前页面|豚豚)?(?:能做什么|可以做什么|能帮我做什么|有什么功能|帮我看看|能干嘛|有哪些操作)[？?。!]?$/.test(q))return {reply:recap()}
   if(coverage()&&/缺口|还差|空岗|排满|多少个?岗位|缺几|排了多少|几个岗位/.test(q)&&!(/怎么|为什么|建议|分析|如何|帮我排|下周|只看|仅看|打开|筛选|查看|切到/.test(q)))return {reply:recap()}
   if(/^(?:请|帮我|麻烦|豚豚|给我|我想|你帮我)*(?:取消|不要|别|不想|先不|不用|停止)/.test(q))return {reply:'好的，我没有改动页面。'}
   const exact=/^(?:请|帮我|麻烦|豚豚|给我|我想|你帮我)*(?:把|将)?([^，。！？：:]{0,9}?)(?:填写为|填为|填成|填写|填入|写上|写成|改为|改成|换成|设为|输入|填上|写下)[：:\s]*(.+)$/s.exec(q)
   if(exact&&!/[?？]/.test(exact[1])){
     const entries=keys.filter(k=>field(k))
     const k=entries.find(k=>[lineFor(k),...(defs()[k].alias||'').split('|')].some(s=>s&&exact[1].includes(s)))||(!exact[1]&&entries.length===1?entries[0]:null)
     if(k)return {steps:[k],draft:requestedText(exact[2])}
   }
   if(here()==='noodle'&&keys.includes('search')&&/^(?:帮我|请|我想|给我)*(?:搜一下|搜一搜|搜索|搜|查找)(?:菜品|菜名)?[：:\s]*[^？?]+$/.test(q)){
     const dish=requestedText(q.split(/搜一下|搜一搜|搜索|搜|查找/).at(-1).replace(/^(菜品|菜名)?[：:\s]*/,''))
     if(dish&&dish.length<=40)return keys.includes('dish')?{steps:['dish'],draft:dish}:{search:dish}
   }
   if(here()==='cafe'&&/^(?:帮我|切到|打开|看|查|显示|请)*(下周|本周)(?:排班|班表)?[，, ]*(?:只看|仅看|还有多少|的|查看)?缺口[。？?]?$/.test(q)){
     const steps=[q.includes('下周')?'next':'now','gaps']
     if(steps.every(k=>keys.includes(k)))return {steps}
   }
   const parts=q.split(/(?:然后|接着|再帮我|再打开|并且|同时|[，,、])/).filter(Boolean)
   const steps=[]
   if(parts.length<=3)for(const part of parts){
     const s=part.trim().replace(/^(请|豚豚|帮我|替我|我想|我要|麻烦|给我|一下|看看|打开|去|看一下|查看|查一下|带我去|带我到|转到|切换到|切到|进入|显示|找到|跳到|切换|看|把|再|并)+/,'').replace(/(一下|吧|页面|。|！|!)$/,'')
     const k=keys.find(k=>!field(k)&&[lineFor(k),...(defs()[k].alias||'').split('|')].some(w=>w&&(w===s||w===part)))
     if(!k)return null
     steps.push(k)
   }
   return steps.length?{steps:[...new Set(steps)]}:null
 }
 async function request(op,extra={},signal){
   if(op==='ask'&&!link)return {needLink:true}
   const r=await fetch('/_tuntun/'+here()+'/agent',{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal,headers:{'Content-Type':'application/json','X-Tuntun':'agent'},body:JSON.stringify({op,id:here(),link,...extra})})
   const data=await r.json().catch(()=>({}))
   if(!r.ok)throw Error('offline')
   return data
 }
 function connection(){
   if(who())return
   const card=el('#tt-pair')
   card.hidden=!card.hidden
   if(!card.hidden)card.querySelector('input')?.focus()
 }
 async function submit(raw,forced){
   const s=raw.trim()
   if(!s||running)return
   syncIdentity();question='';pending=null;pendingShop=null
   if(s.length>400||hasPrivate(s)){message('请去掉联系方式和凭据，最多输入 400 字。');paint();return}
   const history=log.slice(-4).map(x=>(x.mine?'我：':'豚豚：')+x.s.slice(0,260))
   message(s,true)
   const local=native(s,forced)
   if(local?.search){
     const n=target('search')
     if(n)n.click()
     if(target('dish'))preview(['dish'],local.search)
     else {message('请先打开菜品搜索。');paint()}
     return
   }
   if(local){preview(local.steps||[],local.draft,local.reply);return}
   if(who()){
     const match=orders.find(i=>s.includes(assets.topics[i][0])||s===assets.topics[i][1])
     const list=assets.topics[match||order]
     message((standalone?'这里是离线预览，请到正式页使用联网问答。':'本机模式只处理当前页面。')+list[2]+list[3]);paint();return
   }
   const requestNumber=++revision,state=pageStamp(),c=new AbortController()
   running=c
   const job={question:s,tools:available(),coverage:coverage(),history,order,tone:PalWear.toneOf(load(owner())),confirmed:true}
   paint()
   try{
     const signal=AbortSignal.any([c.signal,AbortSignal.timeout(95000)])
     if(shopMode()&&!shop){
       const module=await import(new URL('./noodle-assistant.js',bridge.shopBase))
       shop=module.shopAssistant()
     }
     const res=shopMode()?await shop.ask(s,signal):publicSite?await request('ask',{job},signal):await bridge.agent(job,signal)
     if(requestNumber!==revision)return
     if(state!==pageStamp())throw Error('changed')
     if(res?.needLink){
       linked='off';question=s
       message(publicSite?'自由问答需要连接你电脑上的 Codex。你也可以直接让我打开栏目或填写草稿。':'请先用本产品的本人连接，再发送问题。')
       if(publicSite)el('#tt-pair').hidden=false
     }else{
       if(typeof res?.reply!=='string'||!Array.isArray(res.steps)||res.steps.some(k=>!job.tools.includes(k)))throw Error('offline')
       linked='yes'
       if(shopMode()&&res.action)pendingShop={...res.action,stamp:pageStamp()}
       preview(res.steps,res.draft,res.reply)
     }
   }catch(err){
     if(requestNumber===revision){
       question=s
       message(state!==pageStamp()?'页面已变化，请重新提问。':shopMode()?(err.message==='offline'?'暂时没能处理，请稍后重试。':err.message):'这次没能得到答复，请稍后重试。没有操作页面。')
     }
   }finally{if(requestNumber===revision){running=null;paint()}}
 }
 function render(){
   const p=panel()
   if(!p)return
   syncIdentity()
   p.innerHTML='<header><b>问豚豚</b><button type="button" class="quiet" id="tt-clear">清空</button><button type="button" class="quiet" id="tt-status"></button></header>'+
   '<div id="tt-feed" role="log" aria-live="polite"></div><div id="tt-plan" hidden></div><div id="tt-choices"></div>'+
   '<div class="write"><textarea rows="2" id="tt-input" aria-label="问豚豚" placeholder="问个问题，或说你想做什么…" maxlength="400" autocomplete="off"></textarea><button type="button" id="tt-send" class="primary">发送</button></div>'+
   '<div id="tt-pair" hidden></div>'
   const i=el('#tt-input')
   i.oninput=()=>{question=i.value}
   i.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&!e.shiftKey){e.preventDefault();submit(i.value)}}
   el('#tt-send').onclick=()=>{if(running){invalidate();message('已停止。');paint()}else submit(i.value)}
   el('#tt-clear').onclick=()=>{clear();paint()}
   el('#tt-status').onclick=connection
   const area=el('#tt-pair')
   if(standalone){
     const go={youth:'https://js-sfhy.com/saig/13/',street:'https://jiangan.jidingding.cn/'+({22:'#press',23:'#tour',24:'#event',25:'#check'})[order],noodle:'https://mianguan17.jidingding.cn/',bee:'https://fengniao.jidingding.cn/',stall:'https://kaidian30.jidingding.cn/',consult:'https://zhenduan31.jidingding.cn/',hotel:'https://zhuke32.jidingding.cn/',letter:'https://jiaonang33.jidingding.cn/',cafe:'https://paiban34.jidingding.cn/'}[here()]
     if(go){
       const a=make('a','到正式页提问')
       a.href=go;a.rel='noopener noreferrer';a.target='_blank'
       p.querySelector('header').append(a)
     }
   }
   if(publicSite&&!who()&&!shopMode()){
     area.innerHTML='<div>在自己的电脑上登录 Codex，解压工具，双击「连接豚豚」。仅发送提问、近期对话、可用操作及排班汇总。</div><a href="/_tuntun/'+here()+'/assistant.zip" download>下载工具</a> <input type="text" autocomplete="off" placeholder="配对码" maxlength="24" aria-label="配对码">'
     const code=area.querySelector('input')
     area.append(uiButton('连接',async()=>{
       const s=code.value.trim().replace(/[\s-]/g,'').toLowerCase()
       code.value=''
       const stamp=session()
       try{
         const data=await request('bind',{code:s},AbortSignal.timeout(12000))
         if(stamp!==session())return
         if(!data.link)throw Error()
         link=data.link;linked='yes';area.hidden=true
         message('已连到你的电脑，可以提问了。')
       }catch{message('配对失败，请重新核对。')}
       paint()
     }),uiButton('断开',()=>{clear(true);area.hidden=true;message('已断开豚豚连接。');paint()}))
   }else if(!who()&&!shopMode())area.textContent='请在服务设置中管理连接。'
   paint()
 }
 function leave(){
   if(followUp){followUp=false;stopJob()}
   else clear()
 }
 return {render,leave,clear}
}
const assistant=makeAssistant()

// 在独立的 ShadowRoot 内运行。外层只传入当前题组与明确点击后的回填、求助操作。
const doc=root.ownerDocument
const el=s=>root.querySelector(s)
const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const catalog=assets.catalog,standalone=assets.mode==='demo'
const publicSite=assets.mode==='site'
const orders=catalog.flatMap(x=>x.orders)
const product=()=>catalog.find(x=>x.orders.includes(order))
const two=()=>publicSite?!!table:standalone?[11,13,17,19,22,24,26,28,32,34].includes(order):order===22
let order=orders.includes(22)?22:orders[0], who=0, work=1, active=null, generation=0, saved=true
const desk=()=>order===22
const owner=()=>two()?who:0
const names=['小七','小王']
const defaults=[
  {name:'团团',persona:'yuan',voice:'auto',outfit:PalWear.sets[3][1]},
  {name:'浪花',persona:'wen',voice:'auto',outfit:PalWear.sets[0][1]}
]
const local=new Map(),notes=new Map(),mottos=new Map(),variants=new Map(),drafts=new Map()
let table=null,joining=false,roomEpoch=0
const scope=i=>'tuntun.studio.v1.'+product().id+'.'+(publicSite?(bridge.identity?.()||'personal'):i)
const suit=item=>Number.isInteger(item?.preset)?PalWear.safe(PalWear.sets[item.preset%PalWear.sets.length][1]):PalWear.safe(item)
const wearing=p=>bridge.own?.()?{...p,outfit:suit(bridge.own())}:p
const choiceKey=i=>(table?'table:':'')+order+':'+(desk()?work:0)+':'+i
function load(i){
  if(table&&i!==who)return table.peers[i]?.look||defaults[i]
  const k=scope(i)
  if(local.has(k))return wearing(local.get(k))
  let p=null
  try{p=JSON.parse(localStorage.getItem(k))}catch{}
  const d=defaults[i]
  const clean={
    name:typeof p?.name==='string'&&/^[\p{L}\p{N}· ]{1,8}$/u.test(p.name)&&!/[0-9]{5}/.test(p.name)?p.name:d.name,
    persona:['yuan','meng','wen','self'].includes(p?.persona)?p.persona:d.persona,
    style:typeof p?.style==='string'?p.style.slice(0,40):'',
    voice:['spark','sweet','calm','bright','auto'].includes(p?.voice)?p.voice:'auto',
    outfit:PalWear.safe(p?.outfit||d.outfit)
  }
  if(p||!publicSite)local.set(k,clean)
  return wearing(clean)
}
function persist(i,p){
  local.set(scope(i),p)
  try{localStorage.setItem(scope(i),JSON.stringify(p));saved=true}catch{saved=false}
}
function publicLook(){
  const {name,outfit,voice}=load(who)
  return {name,outfit,voice,tone:PalWear.toneOf(load(who))}
}
function sync(data){
  if(!table||table.i!==data.i||data.version<=table.version)return
  table.version=data.version
  table.peers=data.peers
  if(publicSite)updateNames(data)
  table.alt=data.alt
  work=data.art
  if(!el('#wardrobe').open){
    const focus=el('#idea'),writing=focus&&root.activeElement===focus
    const start=focus?.selectionStart,end=focus?.selectionEnd
    redraw()
    if(writing){el('#idea').focus({preventScroll:true});el('#idea').setSelectionRange(start,end)}
  }
}
async function exchange(op,fields={}){
  const visit=table
  if(!visit)return
  try{
    const data=await bridge.table({op,key:visit.key,...fields})
    if(table!==visit)return
    sync(data)
    return true
  }catch(error){
    if(table!==visit)return
    if(op==='read'||error.message==='同桌已结束')end()
    info(error.message||'连接中断')
    return false
  }
}
function updateNames(data){
  for(let i=0;i<2;i++)names[i]=esc(data.peers[i]?.alias||'同伴')
  if(data.peers.every(Boolean))table.invite=''
}
async function join(extra={}){
  if(joining||table)return
  joining=true
  const epoch=++roomEpoch
  try{
    const data=await bridge.table({op:'join',preferred:who,work,...extra})
    if(epoch!==roomEpoch||!desk()||el('#wardrobe').open){
      await bridge.table({op:'leave',key:data.key}).catch(()=>{})
      return
    }
    who=data.i;work=data.art
    const seat=table={...data}
    if(publicSite)updateNames(data)
    await exchange('dress',{look:publicLook()})
    if(table!==seat)return
    const tick=async()=>{
      if(table!==seat)return
      await exchange('read')
      if(table===seat)seat.timer=setTimeout(tick,publicSite?(doc.hidden?15000:2400):1200)
    }
    seat.timer=setTimeout(tick,1200)
    redraw()
  }catch(error){info(error.message||'同桌暂不可用')}
  finally{joining=false}
}
function end(){
  assistant.leave()
  stop();roomEpoch++
  if(!table)return
  const prev=table;table=null
  if(publicSite){who=0;names.fill('同伴')}
  clearTimeout(prev.timer)
  bridge.table({op:'leave',key:prev.key}).catch(()=>{})
  for(const key of drafts.keys())if(key.startsWith('table:'))drafts.delete(key)
  if(!el('#wardrobe').open)redraw()
}
let context,buffer,sourceNode,reader,serial=0
function stop(){
  ++serial
  reader?.stop()
  try{sourceNode?.stop()}catch{}
  sourceNode=null
  el('[data-speaking]')?.removeAttribute('data-speaking')
}
async function sample(v){
  stop()
  const playbackSequence=serial
  try{
    context??=new (window.AudioContext||window.webkitAudioContext)()
    await context.resume()
    buffer??=publicSite?bridge.audio().then(data=>context.decodeAudioData(data)):context.decodeAudioData(Uint8Array.from(atob(assets.bank),c=>c.charCodeAt(0)).buffer)
    const decoded=await buffer
    if(playbackSequence!==serial)return
    const node=sourceNode=context.createBufferSource(), [start,len]=assets.ranges[v+'_cut9']
    node.buffer=decoded
    node.connect(context.destination)
    const stage=el('.pwStudio')
    stage?.setAttribute('data-speaking','')
    node.onended=()=>{if(playbackSequence===serial){sourceNode=null;stage?.removeAttribute('data-speaking')}}
    node.start(0,start/1000,len/1000)
  }catch{buffer=null;if(playbackSequence===serial)info('声音暂不可用')}
}
const PalCast={...voiceChoices,stop,sample}
function speak(p,text,target){
  stop()
  return reader.speak(text,PalCast.choose(p.voice,PalWear.toneOf(p)),target)
}
reader=window.NoodleTuntunReader({topics:assets.topics,base:bridge.readingBase,notify:info})
function audition(p,notify){
  const text=line(owner(),p)
  notify(text)
  speak(p,text,el('.pwStudio'))
}
function info(text){
  const k=el('.pwInfo')||el('#feedback')
  if(!k)return
  k.textContent=text
  setTimeout(()=>{if(k.isConnected&&k.textContent===text)k.textContent=''},3250)
}
const icons={
 down:'m6 9 6 6 6-6', close:'M6 6l12 12M6 18 18 6',
 shirt:'M8 4 2 7l3 5 3-1v9h8v-9l3 1 3-5-6-3a4 4 0 0 1-8 0Z',
 audio:'M3 9h4l5-4v14l-5-4H3zM16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12',
 check:'m5 12 4 4 10-10', send:'M3 4 21 12 3 20l3-8Zm3 8h15',
 shine:'M10 3Q10 11 2 12Q10 13 10 21Q11 13 19 12Q11 11 10 3ZM19 2v5M16.5 4.5h5',
 edit:'m4 16 11-11a3 3 0 0 1 4 4L8 20l-5 1zM13 7l4 4',
 turn:'M4 10A8.3 8.3 0 0 1 18 6l2 3m0-5v5h-5M20 14A8.3 8.3 0 0 1 6 18l-2-3m0 5v-5h5',
 chat:'M20 12c0 5-5 8-10 7L4 21l1-5a8 8 0 1 1 15-4ZM8 11h.2M12 11h.2M16 11h.2'
}
const icon=k=>'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[k]+'"/></svg>'
const btn=(a,t,c='',extra='')=>'<button type="button" class="'+c+'" data-action="'+a+'" '+extra+'>'+t+'</button>'
const pet=p=>'<span class="pet">'+PalWear.costume(p.outfit)+'</span>'
const tone=p=>PalWear.toneLabel(PalWear.toneOf(p))
const verse=()=>table?assets.art[work][table.alt?4:1]:mottos.get(work)||assets.art[work][1]
function line(i,p=load(i)){
  const a=assets.art[work],flip=!!variants.get(choiceKey(i))
  const core=desk()?(!flip?a[2+i]:i===0?'寄语可以写「'+a[4]+'」':'试试「'+a[1]+'」，跟画面很搭'):assets.topics[order][2+((i+Number(flip))%2)]
  const body=core.replace(/[。！]$/,'')
  switch(PalWear.toneOf(p)){
    case 'yuan':return (desk()?'有啦！':'来试试！')+body+'！'
    case 'meng':return '要不要试试呀？'+body+'～'
    case 'qiao':return '我有个小主意，'+body+'。'
    default:return body+'。'
  }
}
function controls(){
  const o=catalog.map(g=>'<optgroup label="'+g.name+'">'+g.orders.map(n=>'<option value="'+n+'" '+(n===order?'selected':'')+'>'+String(n).padStart(2,'0')+' · '+assets.topics[n][0]+'</option>').join('')+'</optgroup>').join('')
  return '<header class="mast"><div class="brand"><span class="seal">豚</span><strong>'+product().name+'</strong></div>'+
    '<label class="picker"><select id="topic" aria-label="切换赛题" '+(table?'disabled':'')+'>'+o+'</select>'+icon('down')+'</label>'+
    '<div class="people"><small>'+(publicSite?'我的豚豚':'本机演示')+'</small>'+(table?btn('leave','离开同桌','quiet'):two()?'<div class="switch" aria-label="切换演示身份">'+names.map((n,i)=>btn('as'+i,n,'','aria-pressed="'+(who===i)+'"')).join('')+'</div>':'')+
    (standalone?'':btn('close',icon('close'),'round','aria-label="关闭"'))+'</div></header>'
}
function postcard(){
  const a=assets.art[work],m=verse()
  return '<section class="canvas"><div class="paper"><div class="frame"><img class="hero" src="'+assets.pictures[work]+'" alt="'+a[0]+'插画"><div class="calligraphy"><div class="verse">'+esc(m)+'</div><h2>'+a[0]+'</h2><i>江岸</i></div></div></div>'+
  '<div class="catalog">'+assets.art.map(([title],i)=>btn('art'+i,'<img alt="" src="'+assets.pictures[i]+'"><span>'+title+'</span>'+(i===work?icon('check'):''),'','aria-pressed="'+(work===i)+'"')).join('')+'</div>'+
  '<div class="caption"><span>明信片 · 148 × 105 毫米</span><span>生成插画 · 仅供预览</span></div></section>'
}
function seat(i){
  if(publicSite&&table&&i!==who&&!table.peers[i]?.look)return '<div class="waiting">'+(table.invite?'<span>同桌码 <b>'+esc(table.invite)+'</b></span>'+btn('copy','复制','quiet'):'等同伴加入')+'</div>'
  if(table&&i!==who&&!table.peers[i]?.look)return '<div class="waiting">等同伴加入 '+btn('peer','打开同伴页','quiet')+'</div>'
  const p=load(i),isMe=owner()===i
  const content='<b>'+(two()?names[i]:'我')+'</b>'+pet(p)
  const key=choiceKey(i),memo=table?table.peers[i]?.note:notes.get(key)
  return '<div class="seat '+(isMe?'mine':'')+'" data-member="'+i+'"><div class="tag">'+
  (isMe?btn('dress',content,'actor','aria-label="装扮'+(two()?names[i]:'我')+'的豚豚"'):'<span class="actor">'+content+'</span>')+
  '<span class="details"><strong>'+esc(p.name)+'</strong><small>'+tone(p)+'</small></span>'+
  (isMe?btn('dress',icon('shirt')+'装扮','dress'):'')+'</div>'+
  '<div class="bubble"><p>'+esc(line(i,p))+'</p>'+btn('speak'+i,icon('audio'),'listen','aria-label="听'+esc(p.name)+'说"')+'</div>'+
  (memo?'<div class="memo"><b>'+names[i]+'</b> '+esc(memo)+'</div>':'')+'</div>'
}
function options(){
  return '<div class="actions">'+btn('next',icon('turn')+'换个建议','quiet')+
  (desk()?btn('verse',icon('edit')+'换句题字','quiet'):'')+
  (bridge.model?.(order)?btn('ai',icon('shine')+(publicSite?'拟邀请':'智能建议'),'primary'):'')+
  (publicSite?btn('persona','性格','quiet')+btn('voice','声音','quiet'):'')+'</div><div class="answer" role="status" hidden></div>'
}
function chat(){
  return '<section class="board"><div class="board-top"><h2>'+(two()?'同桌讨论':'我的豚豚')+'</h2>'+(desk()&&bridge.table&&!table?btn('join',icon('chat')+'双人同桌','quiet'):'')+'<span>'+(two()?'我是'+names[who]:tone(load(0))+'伙伴')+'</span></div>'+
    '<section id="tt-agent" aria-label="豚豚助手"></section>'+seat(0)+(two()?seat(1):'')+options()+
    (two()?'<div class="write"><input id="idea" maxlength="64" autocomplete="off" placeholder="以'+names[who]+'的身份说一句…" aria-label="我的想法">'+btn('post',icon('send')+' 留言','primary')+'</div>':'')+
    (bridge.fill&&desk()&&bridge.canFill()?btn('fill','填入短句','fill'):'')+'</section>'
}
function redraw(){
  const typing=root.activeElement?.id==='tt-input'
  const pairOpen=el('#tt-pair')?.hidden===false
  stop();generation++
  el('#stage').innerHTML=controls()+'<div class="heading"><span class="chapter"><i></i>'+(desk()?'巴公房子 · 江畔风物':product().name+' · '+assets.topics[order][0])+'</span>'+
    '<h1>'+(desk()?'一起做张明信片':'今天想办什么？')+'</h1></div><div class="layout '+(desk()?'':'single')+'">'+
    (desk()?postcard():'')+chat()+'</div><div id="feedback" role="status"></div>'
  bridge.changed?.(load(owner()))
  assistant.render()
  if(pairOpen)el('#tt-pair').hidden=false
  if(typing)el('#tt-input')?.focus({preventScroll:true})
  if(el('#idea'))el('#idea').value=drafts.get(choiceKey(owner()))||''
}
function dress(firstTab='set'){
  stop()
  const person=owner(),p=load(person),initialScope=scope(person)
  const cabinet=el('#wardrobe')
  const back=()=>{
    stop();cabinet.close();cabinet.replaceChildren();PalWear.reset();redraw()
  }
  active=person
  cabinet.innerHTML=PalWear.page(p,scope(person),{local:true,firstTab,back,
    save:async(name,outfit,persona,style,voice)=>{
      if(owner()!==person||person!==active||scope(person)!==initialScope)throw Error('请重新选择身份')
      if(bridge.publish)await bridge.publish(outfit)
      if(scope(person)!==initialScope)throw Error('请重新选择身份')
      persist(person,{name,outfit,persona,style,voice})
      if(table)await exchange('dress',{look:publicLook()})
      back()
      info(saved?'已保存 · '+name:'本次窗口有效')
    }
  })
  cabinet.showModal()
  cabinet.scrollTop=0
}
function start(n,tab){
  if(n&&order!==n)assistant.clear()
  if(orders.includes(n))order=n
  const artIndex=bridge.artwork?.()
  if(desk()&&[0,1,2].includes(artIndex))work=artIndex
  redraw()
  if(tab)dress(tab)
}
root.innerHTML=(publicSite?'':'<style>'+assets.css+'</style>')+'<div id="stage"></div><dialog id="wardrobe" aria-label="豚豚衣橱"></dialog>'
if(publicSite){
  bridge.style(root,assets.css)
  names.fill('同伴')
}
root.host.style.setProperty('--portrait','url("'+assets.photo+'")')
el('#wardrobe').addEventListener('cancel',e=>{e.preventDefault();el('[data-w=back]')?.click()})
root.addEventListener('change',e=>{if(e.target.id==='topic'){start(+e.target.value);el('#topic')?.focus()}})
root.addEventListener('input',e=>{if(e.target.id==='idea')drafts.set(choiceKey(owner()),e.target.value)})
root.addEventListener('keydown',e=>{if(e.target.id==='idea'&&e.key==='Enter'&&!e.isComposing)el('[data-action=post]').click()})
root.addEventListener('click',async e=>{
  const button=e.target.closest('button[data-action]')
  if(!button||button.disabled||el('#wardrobe').open)return
  const action=button.dataset.action,i=owner(),key=choiceKey(i)
  if(action==='join'){
    if(!publicSite)return join()
    const extra=await bridge.invitation()
    if(extra&&desk()&&!table)return join(extra)
    return
  }
  if(action==='copy'&&table?.invite){
    try{await navigator.clipboard.writeText(table.invite);info('已复制同桌码')}catch{info('请选中同桌码复制')}
    return
  }
  if(action==='voice'||action==='persona')return dress(action)
  if(action==='peer'&&table)return bridge.openPeer()
  if(action==='leave')return end()
  if(table&&action.startsWith('as'))return
  if(action==='close'){stop();bridge.close();return}
  if(action==='dress'){dress();return}
  if(action==='verse'){
    if(table)return exchange('verse',{work})
    const a=assets.art[work]
    mottos.set(work,mottos.get(work)===a[4]?a[1]:a[4])
  }else if(action==='post'){
    const val=el('#idea').value.trim()
    if(!val){el('#idea').focus();return}
    if(/\d{5}|@/.test(val))return info('请勿填写联系方式')
    if(table){
      button.disabled=true
      const done=await exchange('post',{work,message:val})
      button.disabled=false
      if(!done)return
    }else notes.set(key,val)
    drafts.delete(key)
  }else if(action==='next')variants.set(key,!variants.get(key))
  else if(action.startsWith('art')){
    const next=Number(action.at(-1))
    if(table)return exchange('pick',{work:next})
    work=next
  }
  else if(action.startsWith('as'))who=Number(action.at(-1))
  else if(action.startsWith('speak')){
    const j=Number(action.at(-1))
    if(!speak(load(j),line(j),button.closest('.seat')))info('请重新打开豚豚')
    return
  }else if(action==='ai'){
    const ticket=++generation,out=el('.answer')
    button.disabled=true;out.hidden=false;out.textContent='豚豚在想…'
    try{
      const answer=await bridge.ask({order,tone:PalWear.toneOf(load(i)),style:work,confirmed:true})
      if(ticket===generation){
        out.textContent=answer.text
        if(!table&&desk()&&answer.text.length<=14){
          const apply=doc.createElement('button')
          apply.type='button';apply.textContent='采用题字';apply.className='fill'
          apply.onclick=()=>{mottos.set(work,answer.text);redraw()}
          out.append(doc.createElement('br'),apply)
        }
      }
    }catch(err){if(ticket===generation)out.textContent=publicSite?err.message:'暂时连不上，请用本机建议。'}
    finally{button.disabled=false}
    return
  }else if(action==='fill'){
    if(bridge.fill(verse()))bridge.close()
    else info('请先打开文创短句栏')
    return
  }else return
  redraw()
})
doc.addEventListener('visibilitychange',()=>{if(doc.hidden)stop()})
window.addEventListener('pagehide',end)
window.addEventListener('storage',e=>{
  if([scope(0),scope(1)].includes(e.key)){
    local.delete(e.key)
    if(!el('#wardrobe').open&&!el('#idea')?.value)redraw()
  }
})
if(standalone)start(order)
const roomApi={start,end,join,pet:(i)=>pet(load(i)),profile:()=>load(owner()),costume:p=>PalWear.costume(p.outfit),artStyle:()=>assets.css.split('.pwRoom,.pwRoom *')[0]}
roomApi.display=item=>PalWear.costume(suit(item))
roomApi.refresh=()=>{if(!el('#wardrobe').open&&!table&&el('#stage').childElementCount)redraw()}

return roomApi;
});
// 主动提问才使用本人连接。仅开放当前产品的动作和明示汇总。
const cfg=window.document.currentScript
const route=cfg?.dataset.tuntun
if(/^(?:4\d\d|5\d\d)\b/.test(document.title))return
if(route!=='noodle'||!window.NoodleTuntunReader||document.querySelector('[data-tuntun-dock]')||window.top!==window||/\/(?:_owner|personal|admin|connect)(?:\/|$)/.test(location.pathname))return
const audioUrl=new URL('/_tuntun/v2/noodle/voice.mp3',location.origin)
const host=document.createElement('div')
host.setAttribute('data-tuntun-dock',route)
const box=host.attachShadow({mode:'open'})
const style=(shadow,css)=>{
  const sheet=new CSSStyleSheet()
  sheet.replaceSync(css)
  shadow.adoptedStyleSheets=[...shadow.adoptedStyleSheets,sheet]
  // 在禁用内联样式的站点也保留原衣橱配色。只处理本组件生成的固定样式。
  const apply=()=>{
    for(const node of shadow.querySelectorAll('[data-pw-css]')){
      for(const rule of node.dataset.pwCss.split(';')){
        const [name,value]=rule.split(':')
        if(value)node.style.setProperty(name.trim(),value.trim())
      }
      node.removeAttribute('data-pw-css')
    }
  }
  new MutationObserver(apply).observe(shadow,{childList:true,subtree:true})
  apply()
}
const publicCSS=`
:host{all:initial;font:14px/1.5 "Microsoft YaHei",sans-serif;color:#173b36;color-scheme:light}
*{box-sizing:border-box}
[hidden]{display:none!important}
dialog{background:#faf9f2;border:none;color:#193e37;box-shadow:0 16px 75px #13282042;border-radius:20px;margin:auto;padding:0;max-height:95dvh;max-width:97vw;overscroll-behavior:contain}
dialog::backdrop{background:#0b211f66;backdrop-filter:blur(3px)}
#page{width:min(1190px,97vw)}
#page[data-view=single]{width:min(765px,97vw)}
button,input{font:inherit;color:inherit}
button{cursor:pointer;background:#fff;border:1px solid #d5dfd9;padding:8px 13px;border-radius:12px}
button:focus-visible,input:focus-visible{outline:3px solid #e6a14e;outline-offset:2px}
#launch{position:fixed;z-index:2090000000;right:5px;top:56%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:0;min-width:0;width:46px;padding:4px 2px 3px;border-radius:21px 21px 13px 13px;box-shadow:0 3px 14px #14313726;border-color:#dfebe2;background:#fffffff7;color:#174e43;font-size:12px;font-weight:700;touch-action:none;user-select:none;line-height:1.35}
#launch .avatar{display:block;width:36px;line-height:1}
#launch[data-small]{width:38px;height:40px;padding:1px;border-radius:50%}
#launch[data-small] .avatar{width:32px}
#launch[data-small] b{display:none}
#invite{width:min(380px,93vw);padding:22px}
#invite h2{margin:0 0 15px;font-size:20px}
#invite label{display:block;margin:10px 0}
#invite input{display:block;width:100%;margin:5px 0 12px;border:1px solid #c4d2cb;border-radius:9px;padding:10px;font-size:16px}
#invite footer{display:flex;gap:8px;align-items:center;justify-content:space-between}
#invite p{font-size:13px;color:#586b63}
#invite button:last-child{background:#145447;color:#fff}
#invite output{color:#993c2b;display:block;margin:5px 0}
@media print{:host{display:none!important}}
`
box.innerHTML='<button hidden id="launch" type="button" aria-label="我的豚豚" title="我的豚豚，可上下拖动"><span class="avatar"></span><b>豚豚</b></button><dialog id="page" aria-label="我的豚豚"><div data-embedded></div></dialog>'+
'<dialog id="invite" aria-label="双人同桌"><h2>双人同桌</h2><label>我的昵称<input maxlength="6" placeholder="取个昵称" autocomplete="off"></label><label>同桌码<input maxlength="12" placeholder="新建时留空" autocapitalize="characters" autocomplete="off"></label><p>同桌能看到昵称、豚豚和留言。请勿填写私人信息。</p><output role="alert"></output><footer><button type="button">取消</button><button type="button">新建同桌</button></footer></dialog>'
const get=s=>box.querySelector(s)
const popup=get('#page'),launch=get('#launch'),screen=get('[data-embedded]'),content=screen.attachShadow({mode:'open'})
const member=get('#invite')
function invitation(){
  const [alias,invite]=member.querySelectorAll('input'),[back,go]=member.querySelectorAll('button')
  member.querySelector('output').textContent=''
  invite.value='';go.textContent='新建同桌'
  invite.oninput=()=>{go.textContent=invite.value?'加入同桌':'新建同桌'}
  member.showModal()
  return new Promise(resolve=>{
    back.onclick=()=>member.close()
    member.onclose=()=>{invite.value='';resolve(null)}
    go.onclick=()=>{
      const name=alias.value.trim(),code=invite.value.trim().toUpperCase()
      const warn=member.querySelector('output')
      if(!/^[\p{L}·]{1,6}$/u.test(name)){warn.textContent='请用一到六个汉字或字母';return}
      if(code&&!/^[A-Z2-9]{12}$/.test(code)){warn.textContent='请核对同桌码';return}
      resolve({alias:name,invite:code});member.close()
    }
  })
}
async function table(data){
  const response=await fetch('/_tuntun/table',{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json','X-Tuntun':'table'},body:JSON.stringify(data),signal:AbortSignal.timeout(7000),keepalive:data.op==='leave'})
  if(!response.ok)throw Error(({410:'同桌已结束',409:'同桌码已用或无效',429:'请稍后再试',400:'请检查昵称或留言'})[response.status]||'同桌暂不可用')
  return response.json()
}
const isRiver=route==='street'
const pattern=()=>document.querySelector('.pressLayout #patternGrid [aria-pressed=true] img')
const motto=()=>document.querySelector('.pressLayout #motto')
function eventDraft(){
  const form=document.querySelector('form#newMeet')
  const input=form?.querySelector('#evTheme[name="theme"]')
  if(!input)throw Error('先到「办活动」打开新建或编辑页。')
  const theme=input.value.trim()
  if(!theme||theme.length>20)throw Error('请先填好 20 字内的活动主题。')
  const format=form.querySelector('fieldset [data-choice][aria-pressed="true"]')?.dataset.choice
  const names={walk:'走读老街',art:'手作文创',salon:'故事茶会'}
  if(!Object.hasOwn(names,format))throw Error('请先选好活动形式。')
  return {theme,format,name:names[format]}
}
const bridge={
  shopBase:cfg.src,
  readingBase:new URL('./api/tuntun/reading/',cfg.src),
  style,close:()=>popup.close(),changed:paint,
  audio:async()=>{
    const r=await fetch(audioUrl,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'})
    if(!r.ok)throw Error('原声不可用')
    return r.arrayBuffer()
  }
}
if(isRiver)Object.assign(bridge,{
  invitation,table,
  artwork:()=>['red','cyan','amber'].indexOf(pattern()?.getAttribute('src')?.match(/\/(red|cyan|amber)\.(?:jpg|webp|png)(?:\?|$)/)?.[1]),
  canFill:()=>!!motto(),
  fill:value=>{
    const f=motto()
    if(!f||f.readOnly||f.disabled||f.maxLength<value.length)return false
    if(f.value&&f.value!==value&&!window.confirm('替换原来的短句？'))return false
    const details=f.closest('details')
    if(details)details.open=true
    f.value=value;f.dispatchEvent(new Event('input',{bubbles:true}))
    return true
  },
  model:n=>n===22||n===24,
  ask:async({order,style,tone})=>{
    const active=content.querySelector('[data-action="ai"]')
    const current=()=>popup.open&&active?.isConnected&&content.querySelector('#topic')?.value===String(order)
    if(order===24)eventDraft()
    const voice={yuan:'明快',wen:'沉稳',meng:'温柔',qiao:'机灵'}[tone]
    const noLink='请先在「我的书案」连接本人的创作电脑。'
    const status=await fetch('/api/status',{credentials:'same-origin',headers:{'X-Jiang-An':'studio'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)}).then(r=>r.ok?r.json():null).catch(()=>null)
    if(!current())throw Error('已取消')
    if(!status)throw Error('连接暂不可用，请稍后重试。')
    if(!status?.models?.linked||status.models.text==='off')throw Error(noLink)
    const {theme,format,name}=order===24?eventDraft():{theme:['朱窗归燕','一渡江月','茶香入笺'][style],format:'art',name:'明信片手作'}
    const brief='用'+voice+'的口吻，'+(order===24?'邀请大家参加这场'+name+'活动。':'邀请大家一起做江岸明信片。')
    if(!confirm('用本人已连接的 ChatGPT 拟邀请？\n《'+theme+'》 · '+name+' · '+voice+'\n只提交公开主题、形式和写作要求。请勿填写私人信息。'))throw Error('已取消')
    const r=await fetch('/api/wording',{credentials:'same-origin',redirect:'error',method:'POST',headers:{'Content-Type':'application/json','X-Jiang-An':'studio'},body:JSON.stringify({theme,format,brief,confirm:true})}).catch(()=>null)
    if(!current())throw Error('已取消')
    if(order===24){
      const now=eventDraft()
      if(now.theme!==theme||now.format!==format)throw Error('活动有变，请重新拟写。')
    }
    if(!r)throw Error('连接中断，请重试。')
    if(!r.ok)throw Error('创作连接暂不可用')
    const result=await r.json()
    if(!result.copy)throw Error('请再试一次')
    return {text:result.copy}
  }
})
const room=createRoom(content,bridge)
style(box,publicCSS+room.artStyle())
let mini,stamp='',lastNative=null
function paint(p){
  if(route==='youth'&&!document.querySelector('#ttBuddy'))return
  const key=JSON.stringify(p.outfit)
  if(stamp!==key){
    stamp=key
    host.style.setProperty('--portrait',screen.style.getPropertyValue('--portrait'))
    get('.avatar').innerHTML=room.costume(p)
  }
  if(mini){
    mini.host.style.setProperty('--portrait',screen.style.getPropertyValue('--portrait'))
    mini.querySelector('.face').innerHTML=room.costume(p)
    mini.querySelector('b').textContent=p.name
  }
  if(route==='youth'&&lastNative&&lastNative.parentNode?.isConnected)lastNative.innerHTML=room.costume(p)
}
function topic(){
  const hash=location.hash
  if(route==='peace'){
    const key=document.querySelector('.pagebar h1[data-change]')?.dataset.change
    const selected=/^name\.(\d{1,2})$/.exec(key||'')?.[1]??/^#tab(\d{1,2})$/.exec(hash)?.[1]
    if(selected)return +selected>=1&&+selected<=10?+selected:10
    return hash==='#count'?1:hash==='#fall'?3:undefined
  }
  if(isRiver)return /^#tour/.test(hash)?23:/^#event/.test(hash)?24:/^#check/.test(hash)?25:22
  if(route==='noodle')return /ledger/.test(hash)?18:/review/.test(hash)?19:/studio|poster/.test(hash)?20:/member|crew/.test(hash)?21:17
  if(route==='bee'){
    const current=document.querySelector('.module-tab[aria-current="page"]')?.getAttribute('aria-label')
    const tab=({'场地布置':26,'布置方案':26,'物料报价':27,'现场验收':28,'印刷出件':29})[current]
    if(tab)return tab
    if(/^#field(?:=|$)/.test(hash))return 28
    const page=hash.slice(1).split('/').at(-1)
    return /^(quote|cost)$/.test(page)?27:/^(field|progress|site)$/.test(page)?28:/^(print|press)$/.test(page)?29:26
  }
  if(route==='youth'){
    if(/^#guard(?:Log|Chat)?$/.test(hash))return 12
    if(/^#pal(?:Ask|Inbox|Prefs)$/.test(hash))return 15
    if(hash==='#diary')return 16
    return 13
  }
}
function show(){
  if(popup.open)return
  popup.dataset.view=isRiver?'river':'single'
  popup.showModal()
  popup.scrollTop=0
  room.start(topic())
}
popup.addEventListener('close',()=>{room.end();schedule()})
function nativeBuddy(){
  const buddy=document.querySelector('#ttBuddy')
  if(!buddy||buddy.hidden||!buddy.getClientRects().length)return false
  if(!buddy.querySelector('[data-pal-layer]')&&!buddy.dataset.suit&&!document.querySelector('#pwRoom')){
    const cap=document.createElement('span')
    cap.dataset.palLayer=''
    const sh=cap.attachShadow({mode:'open'})
    style(sh,':host{position:absolute;inset:0;pointer-events:none;display:grid;place-items:center}.portrait{width:100%;display:block}'+room.artStyle())
    cap.style.setProperty('--portrait',screen.style.getPropertyValue('--portrait'))
    sh.innerHTML='<span class="portrait"></span>'
    lastNative=sh.querySelector('.portrait')
    const original=buddy.querySelector('.ttMascot')
    if(original){original.style.visibility='hidden';buddy.append(cap);paint(room.profile())}
  }
  return true
}
function attachArt(){
  const pad=document.querySelector('.pressLayout .toolsPad')
  if(!pad||mini?.host.parentNode===pad)return
  const strip=document.createElement('div')
  mini=strip.attachShadow({mode:'open'})
  style(mini,room.artStyle()+'button{box-sizing:border-box;width:100%;display:flex;align-items:center;gap:8px;border:1px solid #d5dccf;background:#f5f6ea;color:#204e45;border-radius:12px;font:14px "Microsoft YaHei",sans-serif;cursor:pointer;padding:7px 10px;margin-bottom:12px}.face{display:inline-block;width:38px;line-height:1}button>span:last-child{margin-left:auto;font-weight:600}')
  mini.innerHTML='<button type="button"><b></b><span class="face"></span><span>双人同桌 ›</span></button>'
  mini.querySelector('button').onclick=()=>{
    show()
    content.querySelector('[data-action=join]')?.click()
  }
  pad.prepend(strip);paint(room.profile())
}
let preferred,drag,moved=false,frame=0,report
// The feedback link is inside its own shadow root. Reserve its complete host
// rectangle, including after a drag, without observing the form or its data.
const reportPosition=new MutationObserver(schedule)
function feedbackBox(limit){
  const node=document.querySelector('private-report')
  if(node!==report){
    reportPosition.disconnect()
    report=node
    if(node)reportPosition.observe(node,{attributes:true,attributeFilter:['style']})
  }
  if(!node)return null
  let r=node.getBoundingClientRect()
  if(!r.width||!r.height)return null
  // A manually dragged link has an absolute top left over from portrait mode.
  if(node.style.top.endsWith('px')&&(r.bottom>limit||r.top<0)){
    const top=Math.max(2,Math.min(limit-r.height-4,r.top))
    if(node.style.top!==top+'px')node.style.top=top+'px'
    r=node.getBoundingClientRect()
  }
  return r
}
function layout(){
  frame=0
  if(!host.isConnected&&document.body)document.body.append(host)
  if(isRiver)attachArt()
  const showNative=route==='youth'&&nativeBuddy()
  if(route==='youth'){
    if(showNative&&!stamp)paint(room.profile())
    launch.querySelector('b').textContent='问豚豚'
    launch.hidden=!showNative||!!document.querySelector('#pwRoom')
  }else launch.hidden=false
  const limit=innerHeight,avoid=feedbackBox(limit)
  if(launch.hidden||drag||popup.open)return
  const base=preferred===undefined?limit*.58:Math.max(9,Math.min(preferred,limit-49)),rects=[]
  for(const node of document.querySelectorAll('button,a,input,textarea,select,summary,[role=button],[data-action],[contenteditable=true]')){
    const r=node.getBoundingClientRect()
    if(r.right>innerWidth-56&&r.width>0&&r.top<limit&&r.bottom>0&&getComputedStyle(node).visibility!=='hidden')rects.push(r)
  }
  let best=Infinity,top=base,small=false
  for(const height of [67,40]){
    const edges=avoid?[avoid.bottom+8,avoid.top-height-8]:[]
    for(const y of [base,10,limit-height-10,...edges,...rects.flatMap(r=>[r.bottom+7,r.top-height-7])]){
      if(y<8||y+height>limit-8)continue
      if(avoid&&y<avoid.bottom+6&&y+height>avoid.top-6)continue
      const left=innerWidth-(height===40?43:51)
      let cost=Math.abs(base-y)+(height===40?165:0)
      for(const r of rects){
        if(y>=r.bottom+5||y+height<=r.top-5||left>=r.right+4)continue
        // Keep small targets (for instance the guest's language switch)
        // usable when every gap is narrower than the launcher.
        const x=r.left+r.width/2,cy=r.top+r.height/2
        const centre=x>=left-3&&x<=innerWidth&&cy>=y-3&&cy<=y+height+3
        const fraction=Math.max(0,Math.min(y+height,r.bottom)-Math.max(y,r.top))/r.height
        cost+=limit*(1+(centre?100:0)+fraction*Math.min(1,50/r.width))
      }
      if(cost<best){best=cost;top=y;small=height===40}
    }
  }
  // Short landscape windows can lack even 40px above and below the link.
  if(!Number.isFinite(best)){small=true;top=Math.max(2,Math.min(base,limit-42))}
  launch.style.right=avoid&&!Number.isFinite(best)?Math.ceil(innerWidth-avoid.left+8)+'px':''
  launch.toggleAttribute('data-small',small)
  launch.style.top=Math.round(top)+'px'
}
function schedule(){if(!frame)frame=requestAnimationFrame(layout)}
launch.onpointerdown=e=>{
  moved=false;drag={y:e.clientY,top:launch.getBoundingClientRect().top}
  launch.setPointerCapture?.(e.pointerId)
}
launch.onpointermove=e=>{
  if(!drag)return
  if(Math.abs(e.clientY-drag.y)>6)moved=true
  if(moved){preferred=Math.max(9,Math.min(innerHeight-70,drag.top+e.clientY-drag.y));launch.style.top=preferred+'px'}
}
launch.onlostpointercapture=()=>{drag=null;schedule()}
launch.onclick=e=>{if(!moved||!e.detail)show()}
for(const type of ['click','keydown','keyup','input','change','submit'])host.addEventListener(type,e=>e.stopPropagation())
document.body.append(host)
paint(room.profile())
layout()
let timer
const later=()=>{clearTimeout(timer);timer=setTimeout(schedule,125)}
new MutationObserver(later).observe(document.documentElement,{subtree:true,childList:true})
window.addEventListener('scroll',later,{passive:true,capture:true})
window.addEventListener('resize',later,{passive:true})
window.addEventListener('hashchange',later)
window.addEventListener('pageshow',later)

// 业务模板在姓名后给出空位。只画该次授权返回的装扮，不扫描姓名、消息正文或输入框。
function bindPeople(){
 const cells=new WeakMap()
 const shared=new CSSStyleSheet()
 shared.replaceSync(room.artStyle()+' :host{display:inline-block!important;position:relative!important;vertical-align:middle!important;width:var(--tt-width,30px)!important;height:var(--tt-width,30px)!important;flex:0 0 auto!important;line-height:1!important;pointer-events:none!important;margin:0 3px!important;padding:0!important;border:none!important;background:transparent!important;overflow:visible!important} :host([hidden]){display:none!important}.shape{display:block;width:100%;height:100%;line-height:1}.pwPet{width:100%!important}@media(max-width:600px){:host{width:min(var(--tt-width,27px),27px)!important;height:min(var(--tt-width,27px),27px)!important}}@media print{:host{display:none!important}}')
 let record=null,ticket=0,activeKey='',reading=false,writing=false,clock=0,sessionVersion=0
 const current=()=>{try{return window.__ttPeople?.()||null}catch{return null}}
 function draw(){
  for(const node of document.querySelectorAll('tt-companion[data-seat]')){
   const slot=node.dataset.seat
   const look=slot==='self'?record?.mine:record?.peers?.[slot]
   node.hidden=!look
   if(!look)continue
   const key=JSON.stringify(look)
   if(cells.get(node)===key)continue
   cells.set(node,key)
   const area=node.shadowRoot||node.attachShadow({mode:'open'})
   area.adoptedStyleSheets=[shared]
   node.style.setProperty('--portrait',screen.style.getPropertyValue('--portrait'))
   if(node.hasAttribute('compact'))node.style.setProperty('--tt-width','22px')
   node.setAttribute('role','img')
   node.setAttribute('aria-label','豚豚')
   area.innerHTML='<span class="shape">'+room.display(look)+'</span>'
   for(const el of area.querySelectorAll('[data-pw-css]')){
    for(const rule of el.dataset.pwCss.split(';')){
     const [k,v]=rule.split(':')
     if(v)el.style.setProperty(k.trim(),v.trim())
    }
    el.removeAttribute('data-pw-css')
   }
  }
 }
 function update(value){
  const was=record
  record=value
  if(was?.scope!==value?.scope||JSON.stringify(was?.mine)!==JSON.stringify(value?.mine)){
   if(was?.scope&&was.scope!==value?.scope){
    sessionVersion++
    if(popup.open){member.close();popup.close()}
   }
   paint(room.profile())
   if(popup.open)room.refresh()
  }
  draw()
 }
 function transition(next){
  const key=next?.key||''
  if(activeKey===key)return
  ++ticket;activeKey=key;clock=0;reading=false
  update(null)
 }
 async function refresh(force=false){
  const ctx=current()
  transition(ctx)
  if(!ctx||writing||reading||document.hidden||!force&&Date.now()-clock<5000)return
  const serial=++ticket
  reading=true;clock=Date.now()
  try{
   const data=await ctx.load({})
   if(serial!==ticket||current()?.key!==ctx.key)return
   if(data?.peers&&!data.denied)update(data)
   else update(null)
  }catch{if(serial===ticket)update(null)}
  finally{if(serial===ticket)reading=false}
 }
 bridge.identity=()=>record?.scope
 bridge.sessionVersion=()=>sessionVersion
 bridge.own=()=>record?.mine
 bridge.publish=async outfit=>{
  const ctx=current()
  if(!ctx&&!activeKey||record?.mine===null&&!record?.scope)return
  if(!ctx||!record?.scope||ctx.key!==activeKey||writing)throw Error('身份变化，请重新打开')
  const serial=++ticket,scope=record.scope
  writing=true;reading=false
  try{
   const data=await ctx.load({scope,outfit})
   if(serial!==ticket||ctx.key!==current()?.key||data?.scope!==scope||!data?.mine)throw Error()
   update(data)
  }catch{throw Error('装扮未同步，请刷新重试')}
  finally{writing=false}
 }
 let frame=0
 function queue(){
  if(frame)return
  frame=requestAnimationFrame(()=>{frame=0;refresh();draw()})
 }
 new MutationObserver(queue).observe(document.body,{subtree:true,childList:true})
 window.addEventListener('pageshow',queue)
 window.addEventListener('focus',()=>refresh(true))
 document.addEventListener('visibilitychange',()=>refresh(true))
 setInterval(()=>{if(!document.hidden)refresh()},5500)
 refresh()
}
bindPeople()

})();
