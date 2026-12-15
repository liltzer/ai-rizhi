"""Track official ComfyUI files. Only link to graphs we can actually parse."""
from concurrent.futures import ThreadPoolExecutor
import json
import re
import urllib.request
from core import stamp
from discover import identifier

REPO='Comfy-Org/workflow_templates'
TEMPLATES={
 'image_qwen_image_edit':('用一句话改照片','选一张照片，写下想改的地方。例如把白天的街道改成夜景。'),
 'image_qwen_image_layered':('把一张图拆成几层','把画面里的物件分开输出，方便单独移动或换背景。'),
 'image_qwen_image_edit_2509_relight':('给照片换个光线','用文字描述光的方向和颜色，试试把室内照片改成夕阳侧光。'),
 'image_z_image_turbo':('从文字画出第一张草图','输入画面描述，生成一张图片。可以先试“雨后小巷，橱窗亮着暖光”。'),
 'video_ltx2_5_flf2v':('给两张图补上中间的动作','选好开头和结尾的画面，生成连接它们的短视频。'),
 'video_ltx2_5_i2v':('让一张静态照片动起来','给一张照片，描述镜头怎么走或人物怎么动，生成视频。'),
 'video_wan2_2_14B_animate':('让画中人跟着示范做动作','准备一张人物图和一段自己有权使用的动作视频，让角色跟着表演。'),
 'video_ltx2_depth_to_video':('用原片的远近关系拍新画面','让新片参考原视频里物体的远近和移动，保留镜头的大致空间变化。'),
 'audio_ace_step_1_t2a_instrumentals':('给短片做一段纯音乐','描述节奏、乐器和气氛，生成一段不带演唱的配乐。'),
 '3d_hunyuan3d_image_to_model':('从一张图做出立体模型','给一张主体清晰的物品照片，生成可以旋转查看的立体文件。')
}

def get_graph(url):
    req=urllib.request.Request(url,headers={'User-Agent':'AI-Rizhi/7.0'})
    with urllib.request.urlopen(req,timeout=18) as r:
        data=r.read(2500001)
    if len(data)>2500000:raise ValueError('Graph too large')
    return json.loads(data)

def template(key,fetch=get_graph):
    title,summary=TEMPLATES[key]
    file='templates/'+key+'.json'
    raw='https://raw.githubusercontent.com/'+REPO+'/main/'+file
    graph=fetch(raw)
    nodes=graph.get('nodes')
    if not isinstance(nodes,list) or not nodes or not isinstance(graph.get('links'),list) or not graph['links']:
        raise ValueError('Missing workflow graph')
    types={n['type'] for n in nodes if isinstance(n.get('type'),str) and not re.fullmatch('[0-9a-f-]{36}',n['type'])}
    if not types:raise ValueError('No typed nodes')
    url='https://github.com/'+REPO+'/blob/main/'+file
    return dict(id=identifier('comfy',file),title=title,summary=summary,originalTitle=file,
      originalSummary=summary,kind='workflow',resourceType='workflow-file',assetType='官方工作流',
      category='ComfyUI 工作流',platform='GitHub',mode='resource',curated=True,checkedAt=stamp(),
      sources=[{'title':'查看原文件','url':url},{'title':'ComfyUI 官方模板库','url':'https://github.com/'+REPO}],
      tags=['官方模板',key.split('_')[0]],fit='已安装 ComfyUI，想直接从一个例子开始的人。',
      start='保存下方的流程文件，拖进 ComfyUI，根据画布上的说明补齐模型，再替换成自己的素材。',
      requirements='需要 ComfyUI 和配套模型。模型和额外组件另行下载，所需显存取决于模型和画面大小。',
      license='模板和使用的模型可能有不同的使用条件，商用前请分别核对。',url=url,downloadURL=raw,
      nodeCount=len(nodes),nodeTypes=sorted(types)[:40],workflowFormat='ComfyUI JSON',
      verification='已核对流程文件的结构，未逐个运行。')

def add_templates(data,fetch=get_graph):
    items={a['id']:a for a in data['items']}
    health=[]
    with ThreadPoolExecutor(max_workers=4) as pool:
        tasks=[(key,pool.submit(template,key,fetch)) for key in TEMPLATES]
        for key,task in tasks:
            try:
                a=task.result()
                items[a['id']]=a
                health.append({'name':key,'ok':True})
            except Exception as error:
                health.append({'name':key,'ok':False,'error':type(error).__name__})
    data['items']=list(items.values())
    data['status']['templates']=health
    return data
