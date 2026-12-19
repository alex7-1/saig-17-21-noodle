import {meituan} from './review-capture.js';
import {randomUUID} from 'node:crypto';
import {samples} from './reviews-sample.js';
import {actions, analyze, refine, sentimentName} from './reviews-engine.js';
import {clean, replyError} from './reviews-policy.js';
import {prepare, digest} from './reviews-import.js';
import {configuredBridge} from './reviews-bridge.js';
import {localReader} from './local-reader.js';
import {available,combine,sentimentScores} from './review-sentiment.js';
import {billingConcern} from './review-alerts.js';

const PENDING = "('draft','approved','sending','unknown','rejected')";
const canChange = new Set(['draft','approved','rejected']);
const finalStates = new Set(['simulated','manual','sent']);
const secretHash = (id,draft,owner,key) => digest(JSON.stringify([id,draft,owner,key]));
const clock = () => Date.now();
const integer = val => /^\d+$/.test(String(val)) && Number.isSafeInteger(Number(val)) ? Number(val) : 0;

export function install(ctx, dependencies={}) {
  const {db,app,demo,only,tx,audit,notify,fail,ask}=ctx;
  const allowOwner=only('owner');
  const root='/api/reviews';
  meituan(ctx);
  const reader=dependencies.reader??localReader(ctx);
  ctx.reviewReader=reader;
  const gateway=()=> demo ? null : (dependencies.bridge ? dependencies.bridge() : configuredBridge(ctx));
  db.exec(`
    CREATE TABLE IF NOT EXISTS r_meta(k TEXT PRIMARY KEY, v TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS r_reviews(
      id INTEGER PRIMARY KEY,
      fingerprint TEXT UNIQUE NOT NULL,
      scope TEXT NOT NULL, ref TEXT, channel TEXT NOT NULL,
      body TEXT NOT NULL, masked INTEGER NOT NULL, rating INTEGER,
      sentiment TEXT NOT NULL, reason TEXT NOT NULL, topic TEXT NOT NULL, suggested TEXT NOT NULL,
      draft TEXT NOT NULL, method TEXT NOT NULL DEFAULT 'local', variant INTEGER NOT NULL DEFAULT 0,
      version INTEGER NOT NULL DEFAULT 1, status TEXT NOT NULL DEFAULT 'draft',
      approvedAt INTEGER, approver INTEGER, proof TEXT, requestId TEXT,
      receipt TEXT, completedAt INTEGER, receivedAt INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS r_tasks(
      id INTEGER PRIMARY KEY, reviewId INTEGER NOT NULL UNIQUE REFERENCES r_reviews(id),
      action TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'open',
      created INTEGER NOT NULL, done INTEGER, closed INTEGER
    );
    CREATE TABLE IF NOT EXISTS r_packtips(
      action TEXT PRIMARY KEY, taskId INTEGER NOT NULL REFERENCES r_tasks(id), started INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS r_steps(
      id INTEGER PRIMARY KEY, reviewId INTEGER NOT NULL REFERENCES r_reviews(id),
      title TEXT NOT NULL, at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS r_step_idx ON r_steps(reviewId,id DESC);
    CREATE INDEX IF NOT EXISTS r_review_search ON r_reviews(status,sentiment);
    CREATE INDEX IF NOT EXISTS r_review_time ON r_reviews(receivedAt DESC,id DESC);
    CREATE INDEX IF NOT EXISTS r_task_state ON r_tasks(state);
  `);
  const get=(query,...args)=>db.prepare(query).get(...args);
  const all=(query,...args)=>db.prepare(query).all(...args);
  const run=(query,...args)=>db.prepare(query).run(...args);
  const meta=k=>get('SELECT v FROM r_meta WHERE k=?',k)?.v||'';
  const mark=(k,v)=>run('INSERT INTO r_meta(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v',k,String(v));
  const step=(id,title,at=clock())=>run('INSERT INTO r_steps(reviewId,title,at) VALUES(?,?,?)',id,title,at);
  const load=id=>get('SELECT * FROM r_reviews WHERE id=?',integer(id))||fail(404,'这条评价不存在');
  const readTask=id=>get('SELECT * FROM r_tasks WHERE id=?',integer(id))||fail(404,'这条整改不存在');
  const packable=action=>['seal','soup','drink','pack','count','addon','note','tool'].includes(action);
  const taskView=row=>row?{id:row.id,action:row.action,text:actions[row.action],state:row.state,created:row.created,done:row.done,closed:row.closed,
    packable:packable(row.action),packing:!!get('SELECT 1 FROM r_packtips WHERE action=?',row.action)}:null;
  const view=(row,details=false)=>{
    const {id,body,masked,rating,sentiment,reason,topic,suggested,draft,method,version,status,channel,approvedAt,completedAt,receivedAt,receipt}=row;
    const item={id,text:body,masked:!!masked,rating,sentiment,reason,topic,suggested,draft,method,version,status,channel,approvedAt,completedAt,receivedAt,receipt,
      task:taskView(get('SELECT * FROM r_tasks WHERE reviewId=?',id))};
    if(details)item.history=all('SELECT title,at FROM r_steps WHERE reviewId=? ORDER BY id DESC LIMIT 20',id);
    if(billingConcern(body))item.ownerCheck=true;
    return item;
  };
  function writeRows(rows,channel,scope='local',isSeed=false,opinions=null,scores=null) {
    const result={added:0,duplicates:0,bad:0,masked:0,firstId:null};
    if(opinions)result.reviewed=0;
    if(scores?.size)result.scored=0;
    const stamp=clock();
    for(let i=0;i<rows.length;i++){
      const item=rows[i];
      if(get('SELECT 1 FROM r_reviews WHERE fingerprint=?',item.fingerprint)){result.duplicates++;continue;}
      let profile=analyze(item.text,item.rating);
      const second=opinions?.get(item.fingerprint);
      if(second)result.reviewed++;
      if(scores?.has(item.fingerprint))result.scored++;
      const choice=combine(profile,item,scores?.get(item.fingerprint),second);
      if(choice){
        profile=analyze(item.text,item.rating,choice.sentiment);
        profile.reason=choice.reason;
      }
      const {sentiment,reason,topic,action,draft}=profile;
      const at=isSeed?stamp-(i+1)*4*60000:stamp;
      const inserted=run('INSERT INTO r_reviews(fingerprint,scope,ref,channel,body,masked,rating,sentiment,reason,topic,suggested,draft,receivedAt) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
        item.fingerprint,scope,item.ref,channel,item.text,item.masked?1:0,item.rating,sentiment,reason,topic,action,draft,at);
      const id=Number(inserted.lastInsertRowid);
      step(id,(isSeed?'模拟评价':'收到评价')+' · '+sentimentName[sentiment],at);
      result.added++;
      if(item.masked)result.masked++;
      if(sentiment==='bad'){result.bad++;if(result.bad===1)result.firstId=id;}
      result.firstId??=id;
    }
    return result;
  }
  if(demo&&!meta('demo50'))tx(()=>{
    writeRows(prepare(samples),'demo','local',true);
    mark('demo50',1);
  });
  // 上次退出时若正在等待回执，重启后只能查证，不能重新发送。
  tx(()=>{
    for(const row of all("SELECT id FROM r_reviews WHERE status='sending'")){
      run("UPDATE r_reviews SET status='unknown',version=version+1 WHERE id=?",row.id);
      step(row.id,'待核对平台回执');
    }
  });
  function changed(user,action,id,task=false){
    audit(user,action,'评价 #'+id);
    notify('reviews');
    if(task)notify('kitchen');
  }
  function current(req){
    const row=load(req.params.id);
    if(req.body?.version!==row.version)fail(409,'评价已变动，请刷新后重试');
    return row;
  }
  function mutable(req){
    const row=current(req);
    if(!canChange.has(row.status))fail(409,'当前状态无法修改，请先核对处理记录');
    return row;
  }
  function checkedDraft(draft){
    const error=replyError(draft);
    if(error)fail(422,error);
    return clean(draft);
  }
  function assertReleased(row){
    if(!row.proof || !row.approvedAt || !row.requestId ||
      row.proof!==secretHash(row.id,row.draft,row.approver,row.requestId))fail(409,'需店主先确认当前回复');
    checkedDraft(row.draft);
  }
  function signed(req,row) {
    if(req.body?.confirm!==true || req.body?.draft!==row.draft)fail(409,'请核对本次回复并确认');
    assertReleased(row);
    if(row.approver!==req.user.id)fail(403,'请由确认此稿的店主操作');
  }
  function update(req,res,row,changes,title){
    // changes 只从内部固定字段构造。每次改稿都撤回前一次确认。
    tx(()=>{
      const keys=Object.keys(changes);
      const done=run('UPDATE r_reviews SET '+keys.map(k=>k+'=?').join(',')+',version=version+1 WHERE id=? AND version=?',
        ...Object.values(changes),row.id,row.version);
      if(!done.changes)fail(409,'评价已在其他设备更新');
      step(row.id,title);
    });
    changed(req.user,title,row.id);
    const item=view(load(row.id),true);
    if(res)res.json(item);
    return item;
  }
  const reset={status:'draft',approvedAt:null,approver:null,proof:null,requestId:null,receipt:null,completedAt:null};
  const summary=()=>get("SELECT count(*) AS pending, count(*) FILTER (WHERE sentiment='bad') AS bad FROM r_reviews WHERE status IN "+PENDING);
  const kitchenTips=()=>all("SELECT id,action FROM r_tasks WHERE state='open' ORDER BY id DESC").map(t=>({id:t.id,text:actions[t.action]}));
  const packingTips=()=>all('SELECT action FROM r_packtips ORDER BY started DESC').map(v=>actions[v.action]).filter(Boolean);
  // Match a past issue to the current service. No customer text leaves the owner view.
  function followUp(supply){
    if(!supply)return null;
    const kinds=[];
    if(supply.waiting)kinds.push('timing','service');
    if(supply.packing)kinds.push('seal','soup','pack','count','addon','note','tool','drink');
    if(!kinds.length)return null;
    const matches=all(`SELECT r.id,r.suggested,t.state,
      EXISTS (SELECT 1 FROM r_steps e WHERE e.reviewId=r.id AND e.title LIKE '模拟评价%') AS sample
      FROM r_reviews r LEFT JOIN r_tasks t ON r.id=t.reviewId
      WHERE r.sentiment='bad' AND (t.state IN ('open','done') OR (t.id IS NULL AND r.status IN ${PENDING}))
      AND r.suggested IN (SELECT value FROM json_each(?))
      ORDER BY sample, CASE t.state WHEN 'done' THEN 0 WHEN 'open' THEN 1 ELSE 2 END,
      CASE WHEN r.suggested=? THEN 0 ELSE 1 END,r.receivedAt DESC,r.id DESC LIMIT 1`,JSON.stringify(kinds),kinds[0]);
    const item=matches[0];
    if(!item)return null;
    const delay=['timing','service'].includes(item.suggested);
    return {id:item.id,sample:!!item.sample,state:item.state||'pending',delay,
      count:delay?supply.waiting:supply.packing,action:actions[item.suggested]};
  }
  const enablePackingTip=task=>run('INSERT INTO r_packtips(action,taskId,started) VALUES(?,?,?) ON CONFLICT(action) DO UPDATE SET taskId=excluded.taskId,started=excluded.started',task.action,task.id,clock());
  const linkState=()=>Boolean(gateway());

  function list(req,res){
    const params=req.method==='POST'?(req.body||{}):req.query;
    const sentiment=Object.hasOwn(sentimentName,params.sentiment)?params.sentiment:null;
    const filter=String(params.filter||'all');
    const cond={
      all:'1=1',pending:'status IN '+PENDING,
      draft:"status='draft'",approved:"status IN ('approved','rejected','unknown','sending')",
      done:"status IN ('simulated','sent','manual','skipped')",
      tasks:"EXISTS(SELECT 1 FROM r_tasks t WHERE t.reviewId=r_reviews.id AND t.state!='closed')"
    };
    const statusCond=Object.hasOwn(cond,filter)?cond[filter]:cond.all;
    const query=clean(params.q).slice(0,60);
    const args=query?[query,query]:[];
    const criteria=statusCond+(query?' AND (instr(body,?)>0 OR instr(topic,?)>0)':'');
    const counts={all:0,good:0,neutral:0,bad:0};
    for(const stat of all('SELECT sentiment,count(*) AS n FROM r_reviews WHERE '+criteria+' GROUP BY sentiment',...args)){
      counts[stat.sentiment]=stat.n;counts.all+=stat.n;
    }
    const perPage=Math.min(integer(params.limit)||60,100);
    const total=sentiment?counts[sentiment]:counts.all;
    const pages=Math.max(1,Math.ceil(total/perPage));
    let page=Math.min(integer(params.page)||1,pages);
    const where=criteria+(sentiment?' AND sentiment=?':'');
    if(sentiment)args.push(sentiment);
    if(integer(params.focus)){
      const focused=get('SELECT pos FROM (SELECT id,row_number() OVER (ORDER BY receivedAt DESC,id DESC) pos FROM r_reviews WHERE '+where+') WHERE id=?',...args,integer(params.focus));
      if(focused)page=Math.ceil(focused.pos/perPage);
    }
    const items=all('SELECT * FROM r_reviews WHERE '+where+' ORDER BY receivedAt DESC,id DESC LIMIT ? OFFSET ?',...args,perPage,(page-1)*perPage).map(r=>view(r));
    const activeTasks=get("SELECT count(*) AS n FROM r_tasks WHERE state!='closed'").n;
    res.json({demo:!!demo,localReview:!!reader,scorer:available(),connected:linkState(),items,counts,summary:summary(),activeTasks,actions,page,pages,total,follow:followUp(ctx.plan?.().summary)});
  }
  app.get(root,allowOwner,list);
  app.post(root+'/find',allowOwner,list);
  app.post(root+'/import',allowOwner,async(req,res)=>{
    let list;
    try{list=prepare(req.body?.rows??req.body?.text);}
    catch(error){return fail(422,error.message);}
    const pending=list.filter(row=>!get('SELECT 1 FROM r_reviews WHERE fingerprint=?',row.fingerprint));
    const [opinions,scores]=await Promise.all([
      reader&&req.body?.localReview===true?reader.review(pending,ctx.askFor?.(req,res)||ask).catch(()=>new Map()):null,
      sentimentScores(pending)
    ]);
    if(ctx.resolveSession&&!ctx.resolveSession(req.sessionID))fail(401,'请重新登录');
    const result=tx(()=>writeRows(list,demo?'demo':'manual','local',false,opinions,scores));
    if(result.added){
      audit(req.user,'导入评价','新增 '+result.added+' 条，差评 '+result.bad+' 条');
      notify('reviews');
    }
    res.json(result);
  });
  app.post(root+'/sync',allowOwner,async(req,res)=>{
    const link=gateway();
    if(!link)fail(409,'尚未启用授权服务，请使用导入');
    const key='cursor:'+link.scope;
    const cursor=meta(key);
    let rows,next;
    try{
      const page=await link.pull(cursor);
      rows=page.items.length ? prepare(page.items,link.scope) : [];
      next=page.cursor;
    }catch{return fail(502,'同步未完成，请核对服务授权和数据格式');}
    if(gateway()?.scope!==link.scope || meta(key)!==cursor)fail(409,'服务状态已变化，请刷新确认');
    const result=tx(()=>{
      const result=writeRows(rows,'gateway',link.scope);
      if(next)mark(key,next);
      return result;
    });
    if(result.added){
      audit(req.user,'同步评价','新增 '+result.added+' 条，差评 '+result.bad+' 条');
      notify('reviews');
    }
    res.json(result);
  });
  app.get(root+'/export',allowOwner,(req,res)=>{
    const items=all("SELECT * FROM r_reviews WHERE approvedAt IS NOT NULL AND status IN ('approved','simulated','manual','sent','rejected') ORDER BY id DESC");
    const rows=items.map(row=>{
      assertReleased(row);
      return {id:row.id,sentiment:row.sentiment,topic:row.topic,status:row.status,approvedAt:row.approvedAt,draft:row.draft};
    });
    if(!rows.length)fail(409,'还没有店主确认过的回复');
    audit(req.user,'导出确认稿','共 '+rows.length+' 条');
    res.json({demo:!!demo,rows});
  });
  app.get(root+'/:id',allowOwner,(req,res)=>res.json(view(load(req.params.id),true)));
  app.post(root+'/:id/draft',allowOwner,(req,res)=>{
    const row=mutable(req);
    const draft=checkedDraft(req.body?.draft);
    if(row.draft===draft)return res.json(view(row,true));
    update(req,res,row,{...reset,draft,method:'owner'},row.approvedAt?'改稿后撤回确认':'已保存草稿');
  });
  app.post(root+'/:id/category',allowOwner,(req,res)=>{
    const row=mutable(req), type=req.body?.sentiment;
    if(typeof type!=='string'||!Object.hasOwn(sentimentName,type))fail(422,'请选择分类');
    if(type===row.sentiment)return res.json(view(row,true));
    const profile=analyze(row.body,row.rating,type);
    update(req,res,row,{...reset,sentiment:type,topic:profile.topic,reason:profile.reason,suggested:profile.action,
      draft:profile.draft,method:'local',variant:0},'店主改为'+sentimentName[type]+'，重新起草');
  });
  app.post(root+'/:id/rewrite',allowOwner,async(req,res)=>{
    const row=mutable(req);
    let variant=row.variant+1;
    let profile=analyze(row.body,row.rating,row.sentiment,variant);
    if(profile.draft===row.draft)profile=analyze(row.body,row.rating,row.sentiment,++variant);
    let result={draft:profile.draft,method:'local'};
    if(req.body?.smart===true){
      result=await refine(profile,ctx.askFor?.(req,res)||ask);
    }
    if(ctx.resolveSession&&!ctx.resolveSession(req.sessionID))fail(401,'请重新登录');
    const latest=mutable(req);
    update(req,res,latest,{...reset,draft:checkedDraft(result.draft),method:result.method,variant},
      result.method==='shop'?'店内模型润色':result.method==='model'?'智能润色完成':'重新起草');
  });
  app.post(root+'/:id/skip',allowOwner,(req,res)=>{
    const row=mutable(req);
    if(req.body?.confirm!==true)fail(409,'请先确认暂不回复');
    update(req,res,row,{...reset,status:'skipped'},'暂不回复');
  });
  app.post(root+'/:id/reopen',allowOwner,(req,res)=>{
    const row=current(req);
    if(!['skipped','approved','rejected'].includes(row.status))fail(409,'当前状态不可退回');
    update(req,res,row,reset,row.status==='skipped'?'重新处理':'退回草稿');
  });
  app.post(root+'/:id/approve',allowOwner,(req,res)=>{
    const row=current(req);
    if(row.status!=='draft')fail(409,'无需重复确认');
    if(req.body?.confirm!==true||req.body?.draft!==row.draft)fail(409,'请先保存并核对当前回复');
    checkedDraft(row.draft);
    const requestId=randomUUID(),approver=req.user.id;
    update(req,res,row,{approvedAt:clock(),approver,proof:secretHash(row.id,row.draft,approver,requestId),requestId,status:'approved'},'店主已确认');
  });
  app.post(root+'/:id/copy',allowOwner,(req,res)=>{
    const row=current(req);
    if(!['approved','rejected','manual','simulated','sent'].includes(row.status))fail(409,'只可复制已确认稿');
    assertReleased(row);
    res.json({id:row.id,draft:row.draft,version:row.version});
  });
  app.post(root+'/:id/manual',allowOwner,(req,res)=>{
    const row=current(req);
    if(row.channel!=='manual'||row.status!=='approved'||demo)fail(409,'仅可登记已确认的人工发布');
    signed(req,row);
    update(req,res,row,{status:'manual',completedAt:clock()},'店主登记已人工发布');
  });
  async function dispatch(req,res,checkOnly){
    const existing=load(req.params.id);
    if(finalStates.has(existing.status)) {
      signed(req,existing);
      return res.json(view(existing,true));
    }
    const row=current(req);
    signed(req,row);
    if(checkOnly ? row.status!=='unknown' : !['approved','rejected'].includes(row.status))
      fail(409,row.status==='unknown'?'请先核对平台回执，不要重复发送':'请检查当前处理进度');
    if(row.channel==='demo'&&demo&&!checkOnly){
      return update(req,res,row,{status:'simulated',completedAt:clock()},'模拟完成，未对外发送');
    }
    if(row.channel!=='gateway'||demo)fail(409,'请复制确认稿，在原平台人工发布');
    const link=gateway();
    if(!link || link.scope!==row.scope)fail(409,'原服务授权不可用，请核对后再处理');
    const sending=update(req,null,row,{status:'sending'},checkOnly?'核对回执中':'等待服务商回执');
    let result;
    try{result=await link.dispatch(row,checkOnly);}
    catch{result={state:'unknown'};}
    if(result?.state==='sent'&&result.proof)
      return update(req,res,sending,{status:'sent',completedAt:clock(),receipt:result.proof},'已核对平台回执');
    if(result?.state==='rejected')
      return update(req,res,sending,{status:'rejected'},'平台明确未受理，可人工重试');
    update(req,res,sending,{status:'unknown'},'回执不明，仅可核对状态');
  }
  app.post(root+'/:id/send',allowOwner,(req,res)=>dispatch(req,res,false));
  app.post(root+'/:id/check',allowOwner,(req,res)=>dispatch(req,res,true));

  app.post(root+'/:id/task',allowOwner,(req,res)=>{
    const row=current(req);
    const action=req.body?.action||row.suggested;
    if(billingConcern(row.body)&&!(row.suggested==='safe'&&action==='safe'))fail(409,'请店主核对收款记录，后厨只处理食品安全事项');
    if(typeof action!=='string'||!Object.hasOwn(actions,action))fail(422,'请选择整改事项');
    if(get('SELECT 1 FROM r_tasks WHERE reviewId=?',row.id))fail(409,'此条评价已经派过整改');
    tx(()=>{
      run('INSERT INTO r_tasks(reviewId,action,created) VALUES(?,?,?)',row.id,action,clock());
      step(row.id,'已派后厨整改');
    });
    changed(req.user,'派发后厨整改',row.id,true);
    res.json(view(load(row.id),true));
  });
  app.post(root+'/tasks/:id/done',only('owner','kitchen'),(req,res)=>{
    const task=readTask(req.params.id);
    if(task.state==='open'){
      tx(()=>{
        run("UPDATE r_tasks SET state='done',done=? WHERE id=?",clock(),task.id);
        step(task.reviewId,'整改完成，待复查');
      });
      changed(req.user,'提交整改结果',task.reviewId,true);
    }
    // 后厨永远看不到顾客反馈正文或店主草稿。
    res.json(taskView(readTask(task.id)));
  });
  app.post(root+'/tasks/:id/review',allowOwner,(req,res)=>{
    const task=readTask(req.params.id),decision=req.body?.decision;
    if(task.state!=='done')fail(409,'当前事项不需要复查');
    if(!['close','return'].includes(decision))fail(422,'请选择通过或退回');
    const closing=decision==='close',title=closing?'店主复查通过':'店主退回整改';
    tx(()=>{
      if(closing){
        run("UPDATE r_tasks SET state='closed',closed=? WHERE id=?",clock(),task.id);
        if(packable(task.action))enablePackingTip(task);
      }
      else run("UPDATE r_tasks SET state='open',done=NULL WHERE id=?",task.id);
      step(task.reviewId,title);
    });
    changed(req.user,title,task.reviewId,true);
    res.json(view(load(task.reviewId),true));
  });
  app.post(root+'/tasks/:id/packing',allowOwner,(req,res)=>{
    const task=readTask(req.params.id);
    if(!packable(task.action)||task.state!=='closed'||typeof req.body.enabled!=='boolean')fail(409,'请先复查打包事项');
    const title=req.body.enabled?'开启打包提醒':'关闭打包提醒';
    tx(()=>{
      if(req.body.enabled)enablePackingTip(task);
      else run('DELETE FROM r_packtips WHERE action=?',task.action);
      step(task.reviewId,title);
    });
    changed(req.user,title,task.reviewId,true);
    res.json(view(load(task.reviewId),true));
  });
  // 自带练习评价不参与经营决策。店主主动交办的后厨任务仍然有效。
  const businessSummary=()=>get("SELECT count(*) AS pending, count(*) FILTER (WHERE sentiment='bad') AS bad FROM r_reviews r WHERE status IN "+PENDING+" AND NOT EXISTS (SELECT 1 FROM r_steps e WHERE e.reviewId=r.id AND e.title LIKE '模拟评价%')");
  return {summary,businessSummary,kitchenTips,packingTips,followUp};
}
