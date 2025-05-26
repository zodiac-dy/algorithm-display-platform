# API接口文档
## 基准字段
采用json格式字符串进行通信,主要字段如下

|字段|含义|
|---|---|
|requestID|唯一请求ID，用于追踪请求，响应部分应该与请求部分一致|
|operation|操作指令，响应与请求通常保持一致|
|uid|请求方的userID|
|params|操作指令具体参数|
|authToken|认证令牌，首次登录成功后由后端给出，前端在活跃期间每次发送指令都需带此令牌，保证操作权限|
|timestamp|时间戳，若多机运行则由发送端授时|
|status|状态描述，成功时为1，失败时为状态描述（错误码）|

## 接口规范

### 响应格式
1. 请求格式：
```json
{
    "requestID":"string",
    "operation":"xxx",
    "uid":"string",
    "params":[{}],
    "authToken":"string",
    "timestamp":"20250101_11_45_14"
}
```
2. 响应格式：<br>
```json
{
    "requestID":"string",
    "operation":"xxx",
    "uid":"string",
    "status":"string",
    "params":[{}],
    "authToken":"string"
}
```
需要注意的是后续不同操作指令中operation和params字段内容不同，文档仅列出不同处，其余字段未列出但仍需按规定传输，若未约定参数可以填空值。

## 用户认证与跳转请求

### 功能域跳转请求

* request：

|字段|内容|
|---|---|
|operation|user_jump|
|params|对应功能域名称，1为数据域，2为训推域，3为能力评估域|
|authToken|若已登录过则带上令牌|

```json
{
    "requestID":"string",
    "operation":"user_jump",
    "uid":"string",
    "params":{"destination": 1},
    "authToken":"string"
}
```

* response

|字段|内容|
|---|---|
|operation|user_jump|
|params|-|
|status|1可以跳转，0不能跳转(需要登录)，2不能跳转(已登录但用户权限不足),负数为错误码|

```json
{
    "requestID":"string",
    "operation":"user_jump",
    "uid":"string",
    "params":{},
    "status" : 1
}
```

### 用户登录

* request：

|字段|内容|
|---|---|
|operation|user_login|
|params|用户id，用户密码|

```json
{
    "requestID":"string",
    "operation":"user_login",
    "uid":"string",
    "params":{"id": "string", "password": "string"}
}
```

* response

|字段|内容|
|---|---|
|operation|user_login|
|params|-|
|status|1登录成功，0登录失败请检查用户名或密码,负数为错误码|
|authToken|身份认证令牌，首次登录成功后由后端给出，前端在活跃期间每次发送指令都需带此令牌，保证操作权限|

```json
{
    "requestID":"string",
    "operation":"user_login",
    "uid":"string",
    "params":{},
    "status" : 1,
    "authToken":"string"
}
```

### 用户注册

* request：

|字段|内容|
|---|---|
|operation|user_register|
|params|用户id，用户密码,再次输入用户密码，用户类别（1 数据管理员，2 深度学习管理员， 3 访客）|

```json
{
    "requestID":"string",
    "operation":"user_register",
    "uid":"string",
    "params":{"id": "string",
             "password": "string"，
             "password2": "string",
             "type": 1
             }
}
```

* response

|字段|内容|
|---|---|
|operation|user_register|
|params|-|
|status|1注册成功，0注册失败有重复用户名,负数为错误码|

```json
{
    "requestID":"string",
    "operation":"user_login",
    "uid":"string",
    "params":{},
    "status" : 1
}
```

## 数据仓库
### 文件状态心跳
用于展示当前原始数据仓库数据包状态信息，包括名称、是否格式化\筛选、进度条状态等
|字段|内容|
|---|---|
|operation|dataheartbeat|
|params|数据包列表：{id、包大小（KB）、包自身属性、最后修改时间、当前状态、进度条状态（根据状态决定是否显示）}|

数据包当前状态包含以下几种：
* 导入中：importing
* 已导入未格式化：imported
* 格式化中：formating
* 已格式化未筛选：formated
* 自动化筛选中：autofiltering
* 已完成自动化筛选：autofilted
* 已筛选：filtered 

数据包自身属性包含以下几种：
* 源自图片：imageonly
* 源自视频：videoonly
* 源自图片+视频：imageandvideo

包进度条状态为当前处理进度百分比（0-100）

* 示例：当前有三个数据包，其中第一个数据包正在格式化中，数据包中的文件格式为仅有图片，进度条状态为50%。第二个数据包已完成格式化，数据包中的文件格式为仅有视频，进度条状态为100%。第三个数据包正在自动化筛选中，数据包中的文件格式为图片与视频均有，进度条状态为80%。
```json
{
    "operation":"dataheartbeat",
    "params":[
        {
            "id":"20250404dataset",
            "size":114514,
            "last_modified":"20250101_11_45_14",
            "status":"formating",
            "attribute":"imageonly",
            "progress":0.5
        },
        {
            "id":"20250405dataset",
            "size":114514,
            "last_modified":"20250101_11_45_14",
            "status":"formated",
            "attribute":"videoonly",
            "progress":100
        },
        {
            "id":"20250406dataset",
            "size":114514,
            "last_modified":"20250101_11_45_14",
            "status":"autofiltering",
            "attribute":"imageandvideo",
            "progress":80
        }
],
    "authToken":"string" // 认证令牌
}
```

### 原始数据仓-用户导入
用户在前端点击导入时，前端直接访问本地文件（仅限媒体文件），用户选择本地文件之后点击确定，则生成一个文件列表，返回给后端。

|字段|内容|
|---|---|
|operation|rawdataimport|
|params|文件列表：{文件名、文件类型、文件大小、最后修改时间},{...}|

* request：请求导入下方两个文件为原始数据仓库中的数据，返回给后端。导入过程中的进度条由后端发来的文件状态心跳显示。
```json
{
    "requestID":"string",
    "operation":"rawdataimport",
    "uid":"string",
    "params":[
        {"filename":"xxx.raw",
        "type":"raw",
        "size":114514,
        "last_modified":"20250101_11_45_14"
        },
        {"filename":"xxx.mp4",
        "type":"mp4",
        "size":191980,
        "last_modified":"20250101_19_19_08"
        }
        ],
    "authToken":"string"
}
```

### 原始数据仓-数据格式化

用户在数据包上右键点击格式化时，前端向后端发送此命令，格式化过程进度条由心跳中数据显示

|字段|内容|
|---|---|
|operation|format|
|params|数据包id|

* request：
```json
{
    "requestID":"string",
    "operation":"format",
    "uid":"string",
    "params":{"id":"114514"},
    "authToken":"string"
}
```
* response：

|字段|内容|
|---|---|
|operation|format|
|params|-|
|status|1|
```json
{
    "requestID":"string",
    "operation":"format",
    "uid":"string",
    "status":"1",
    "params":[{}],
    "authToken":"string"
}
```
若没问题则开始格式化，同时向前端发送status=1，若有其他问题会显示不同错误码

### 原始数据仓-数据筛选

注意：用户选定的筛选数据包状态显示需要依据心跳中对应状态，如用户选择了id为114514的数据包，筛选过程中该数据包状态字段"status"可能为【 已格式化未筛选：formated】、【自动化筛选中：autofiltering】、【已完成自动化筛选：autofilted】，数据包页面均按照【已格式化未筛选：formated】进行显示，若用户在筛选浮窗中启动了自动化筛选，则心跳中对应包状态会变为autofiltering，利用"progress"字段的值来完成筛选浮窗中进度条显示。

#### 用户点击数据筛选后，发送筛选服务启动请求：  

|字段|内容|
|---|---|
|operation|filter|
|params|数据包id|

* request：
```json
{
    "requestID":"string",
    "operation":"filter",
    "uid":"string"
    "params":{
        "id":"114514"
        },
    "authToken":"string"
}
```
* response：

后端反回文件列表

|字段|内容|
|---|---|
|operation|filter|
|params|文件列表|
|status|1|

```json
{
    "requestID":"string",
    "operation":"autofilter",
    "uid":"string",
    "params":[
        //这里列表中图片会按照文件名进行排序
        {
            "name": "图片文件名.jpg",
            "thumb": "缩略图路径.jpg", 
            "original": "原图路径.jpg" 
        },
        {
            "name": "图片文件名.jpg",
            "thumb": "缩略图路径.jpg", 
            "original": "原图路径.jpg" 
        }
    ],
    "status":"1",
    "authToken":"string"
}
```

#### 用户点击自动化筛选后，发送自动化筛选请求：

|字段|内容|
|---|---|
|operation|autofilter|
|params|数据包id|

* request：
```json
{
    "requestID":"string",
    "operation":"autofilter",
    "uid":"string"
    "params":{
        "id":"114514"
        },
    "authToken":"string"
}
```

* response：

自动化筛选完成后，会返回两个列表

|字段|内容|
|---|---|
|operation|autofilter|
|params|自动化筛选的两个列表|
|status|1|

```json
{
    "requestID":"string",
    "operation":"autofilter",
    "uid":"string"
    "params":{
        "unfiltered": [  // 未通过筛选需要人工审核的图片列表
            {
                "name": "图片文件名.jpg",
                "thumb": "缩略图路径", 
                "original": "原图路径" 
            },
            {
                "name": "图片文件名.jpg",
                "thumb": "缩略图路径", 
                "original": "原图路径" 
            }
        ],
        "filtered": [  // 通过筛选的图片列表
            {
                "name": "图片文件名.jpg",
                "thumb": "缩略图路径", 
                "original": "原图路径" 
            }，            
            {
                "name": "图片文件名.jpg",
                "thumb": "缩略图路径", 
                "original": "原图路径" 
            }
        ]
    },
    "status":"1",
    "authToken":"string"
}
```



#### 用户最终筛选完成，点击完成按钮，前端发送筛选完成指令：

筛选完成，前端发送筛选完成指令，包含两个列表,发送完成后即可关闭筛选浮窗

* request：

|字段|内容|
|---|---|
|operation|filtered|
|params|筛选完成最终的两个列表|

```json
{
    "requestID":"string",
    "operation":"filtered",
    "uid":"string"
    "params":{
        "unfiltered": [  
            // 未通过筛选的图片列表
            {
                "name": "图片文件名.jpg",
                "thumb": "缩略图路径", 
                "original": "原图路径" 
            },
            {
                "name": "图片文件名.jpg",
                "thumb": "缩略图路径", 
                "original": "原图路径" 
            }
        ],
        "filtered": [  
            // 通过筛选的图片列表
            {
                "name": "图片文件名.jpg",
                "thumb": "缩略图路径", 
                "original": "原图路径" 
            }，            
            {
                "name": "图片文件名.jpg",
                "thumb": "缩略图路径", 
                "original": "原图路径" 
            }
        ]
    },
    "authToken":"string"
}
```

* response：

|字段|内容|
|---|---|
|operation|filtered|
|params|-|
|status|1|

```json
{
    "requestID":"string",
    "operation":"filtered",
    "uid":"string",
    "status":"1",
    "params":[{}],
    "authToken":"string"
}
```

### 标注部分

#### 标注-用户打开标注功能域

前端向后端请求标注任务列表
|字段|内容|
|---|---|
|operation|get_labellist|
|params|-|

* request：
```json
{
    "operation":"get_labellist",
    "params":[],
    "authToken":"string"
}
```
* response：

|字段|内容|
|---|---|
|operation|get_labellist|
|params|{任务名称、任务描述、任务状态}|
|status|1|

任务状态包括：
* 未标注：unlabeled
* 标注中：labeling
* 标注完成：labeled


```json
{
    "operation":"get_labellist",
    "params":{        
        {"name":"aaa",
        "desc":"ssssssss",
        "labelstatus":"unlabeled",
        },
        {"name":"sss",
        "desc":"bbbbbbbb",
        "labelstatus":"labeling",
        }
    },
    "authToken":"string"
}
```

#### 标注-用户在新建标注任务页面点击添加图片数据

前端向后端请求合适的数据包列表
|字段|内容|
|---|---|
|operation|get_labeldata|
|params|-|

* request：
```json
{
    "operation":"get_labeldata",
    "params":[],
    "authToken":"string"
}
```
* response：

返回值中信息类似心跳中所包含内容，前端仅选择必要的内容进行展示
|字段|内容|
|---|---|
|operation|get_labeldata|
|params|{id、包大小、包自身属性、最后修改时间}|
|status|1|

任务状态包括：
* 未标注：unlabeled
* 标注中：labeling
* 标注完成：labeled


```json
{
    "operation":"get_labellist",
    "params":[        
        {"id":"aaa",
        "size":"114514",
        "attribute":"imageonly",
        "last_modified":"20250101_11_45_14",
        },
         {"id":"bbb",
        "size":"114514",
        "attribute":"videoonly",
        "last_modified":"20250101_11_45_14",
        }],
    "authToken":"string"
}
```

#### 标注-用户在新建标注任务页面点击新标注任务确认

前端向后端发送当前新建的标注任务信息，包括任务名称、任务描述、任务包含的数据包列表
|字段|内容|
|---|---|
|operation|newlabel_confirm|
|params|任务名称、任务描述、数据包列表{"id"}|

* request：
```json
{
    "operation":"newlabel_confirm",
    "params":[
        "name":"sss",
        "desc":"xxxxxxxxxxxxxxxzzz",
        "datalist":[
            {"id":"114514"},
            {"id":"191980"}
            ]
        ],
    "authToken":"string"
}
```
* response：

返回值中包含新的任务列表用于刷新页面
|字段|内容|
|---|---|
|operation|newlabel_confirm|
|params|{任务名称、任务描述、任务状态}|
|status|1|


```json
{
    "operation":"newlabel_confirm",
    "params":[        
        {"name":"aaa",
        "desc":"ssssssss",
        "labelstatus":"unlabeled",
        },
        {"name":"sss",
        "desc":"bbbbbbbb",
        "labelstatus":"labeling",
        }],
    "status":1,
    "authToken":"string"
}
```


#### 标注-用户在标注任务列表页面点击复制任务

|字段|内容|
|---|---|
|operation|label_copy|
|params|复制的任务id|

* request：
```json
{
    "operation":"label_copy",
    "params":[
        "id":"114514"
        ],
    "authToken":"string"
}
```
* response：

返回值中包含新的任务列表用于刷新页面
|字段|内容|
|---|---|
|operation|label_copy|
|params|{任务名称、任务描述、任务状态}|
|status|1|


```json
{
    "operation":"label_copy",
    "params":[        
        {"name":"aaa",
        "desc":"ssssssss",
        "labelstatus":"unlabeled",
        },
        {"name":"sss",
        "desc":"bbbbbbbb",
        "labelstatus":"labeling",
        }],
    "status":1,
    "authToken":"string"
}
```

#### 标注-用户在标注任务列表页面点击删除任务

|字段|内容|
|---|---|
|operation|label_delete|
|params|删除的任务id|

* request：
```json
{
    "operation":"label_delete",
    "params":[
        "id":"114514"
        ],
    "authToken":"string"
}
```
* response：

返回值中包含新的任务列表用于刷新页面
|字段|内容|
|---|---|
|operation|label_delete|
|params|{任务名称、任务描述、任务状态}|
|status|1|


```json
{
    "operation":"label_delete",
    "params":[        
        {"name":"aaa",
        "desc":"ssssssss",
        "labelstatus":"unlabeled",
        },
        {"name":"sss",
        "desc":"bbbbbbbb",
        "labelstatus":"labeling",
        }],
    "status":1,
    "authToken":"string"
}
```

#### 标注-用户在标注任务列表页面点标注按钮

前端发送跳转标注页面请求
|字段|内容|
|---|---|
|operation|goto_label|
|params|任务id|

* request：
```json
{
    "operation":"goto_label",
    "params":[
        "id":"114514"
        ],
    "authToken":"string"
}
```
* response：

返回值中包含该标注任务详细信息
|字段|内容|
|---|---|
|operation|goto_label|
|params|数据包名称、简述、总量、已标注数量、标签类型{"种类1":数量,"种类2":数量}|
|status|1|


```json
{
    "operation":"goto_label",
    "params": {
        "name": "示例数据包",
        "brief": "图像分类标注数据集",
        "total": 1500,
        "labeled_count": 800,
        "label_stats": {
            "capybaras": 350,
            "dogs": 450
        }
    },
    "status":1,
    "authToken":"string"
}
```


#### 标注-用户点击开始标注按钮

前端发送开启标注命令
|字段|内容|
|---|---|
|operation|start_label|
|params|任务id|

* request：
```json
{
    "operation":"start_label",
    "params":[
        "id":"114514"
        ],
    "authToken":"string"
}
```
* response：

|字段|内容|
|---|---|
|operation|start_label|
|params|-|
|status|1|

```json
{
    "operation":"start_label",
    "params": "",
    "status":1,
    "authToken":"string"
}
```

#### 标注-用户完成标注，关闭了标注软件

后端向前端发送标注完成指令

|字段|内容|
|---|---|
|operation|label_done|
|params|数据包名称、简述、总量、已标注数量、标签类型{"种类1":数量,"种类2":数量}|

* request：
```json
{
    "operation":"label_done",
    "params":{
        "name": "示例数据包",
        "brief": "图像分类标注数据集",
        "total": 1500,
        "labeled_count": 800,
        "label_stats": {
            "capybaras": 350,
            "dogs": 450
        }
    },
    "authToken":"string"
}
```
* response：

|字段|内容|
|---|---|
|operation|label_done|
|params|-|
|status|1|

```json
{
    "operation":"label_done",
    "params": "",
    "status":1,
    "authToken":"string"
}
```

#### 标注-用户点击封包

前端向后端发送封包指令

|字段|内容|
|---|---|
|operation|label_over|
|params|id|

* request：
```json
{
    "operation":"label_over",
    "params":{
        "id": "114514"
    },
    "authToken":"string"
}
```
* response：

|字段|内容|
|---|---|
|operation|label_over|
|params|{任务名称、任务描述、任务状态}|
|status|1|

```json
{
    "operation":"label_over",
    "params":{        
        {"name":"aaa",
        "desc":"ssssssss",
        "labelstatus":"unlabeled",
        },
        {"name":"sss",
        "desc":"bbbbbbbb",
        "labelstatus":"labeling",
        }
    },
    "status":1,
    "authToken":"string"
}
```

## 训推管理

### 训练任务历史列表展示（点击“任务导入”按钮时请求）
request：
```json
{   
    "operation":"get_traintasklist"
}
```
response：
```json
{   
    "operation":"get_traintasklist",
    "params":{
        "trainTaskList":[
            {"id":int,
            "algorithmID":int,
            "algorithmName":String,
            "algorithmDescribe":String,
            "paramID":int,
            "paramName":String,
            "weightID":int,
            "weightName":String,
            "date":String
            },
            {"id":int,
            "algorithmID":int,
            "algorithmName":String,
            "algorithmDescribe":String,
            "paramID":int,
            "paramName":String,
            "weightID":int,
            "weightName":String,
            "date":String
            }],
        "isNull":bool}
}
```

### 算法列表展示（点击“模型训练”这一大项时就请求）
request：
```json
{   
    "operation":"get_algorithmlist"
}
```
response：
```json
{   
    "operation":"get_algorithmlist",
    "params":{
        "algorithmList":[
            {"id":int,
            "name":string,
            "describe":string   
            },
            {"id":int,
            "name":string,
            "describe":string  
            }],
        "isNull":bool}
}
```
### 推荐参数方案列表展示（在下拉菜单点击某一算法后请求）
request：
```json
{   
    "operation":"get_recommendparamlist",
    "params":{
        "algorithmID":int}
}
```
response：
```json
{   
    "operation":"get_paramrecommendlist",
    "params":{
        "paramrecommendList":[
            {"id":int,
            "name":string,
            "describe":string   
            },
            {"id":int,
            "name":string,
            "describe":string  
            }],
        "isNull":bool}
}
```



### 推荐参数查看详情（点击“查看详情”时请求）
request：
```json
{   
    "operation":"get_recommendparam_detail",
    "params":{
        "paramID":int}
}
```
response：
```json
{   
    "operation":"get_recommendparam_detail",
    "params":{
        "recommendparamDetail":json,
        "isNull":bool}
}
```

<!-- ### 推荐参数保存
request：
```json
{   
    "operation":"save_recommendparam_detail",
    "paramID":int,
    "recommendparamDetail":json
}
```
response：
```json
{   
    "operation":"save_recommendparam_detail",
    "state":int
}
``` -->

### 某算法智能体列表展示（在下拉菜单点击某一算法后请求）
request：
```json
{   
    "operation":"get_algo_weightlist",
    "params":{
        "algorithmID":int}
}
```
response：
```json
{   
    "operation":"get_algo_weightlist",
    "params":{
        "weightList":[
            {"id":int,
            "name":string,
            "date":string,
            "score":float 
            },
            {"id":int,
            "name":string,
            "date":string,
            "score":float  
            }],
        "isNull":bool}
}
```
### 训练用数据集列表展示（在算法设置这一步时，点击“下一步”时请求）
todo
request：
```json
{   
    "operation":"get_datasetlist",
    "params":{
        "algorithmID":int
    }
}
```
response：
```json
{   
    "operation":"start_train",
    "params":{
        "datasetID":string,
        "detectType":string,
        "mainEvn":string,
        "mainTargetType":string,
        "size":int
    }
}
```
### 启动训练（点击“开始训练”时请求）
request：
```json
{   
    "operation":"start_train",
    "params":{
        "algorithmID":int,
        "useRecommendParam":bool,
        "recommendParamID":int,
        "paramContent":json,
        "weightID":int,
        "datasetID":int}
}
```
response：
```json
{   
    "operation":"start_train",
    "params":{
        "state":int}
}
```


### 全部智能体列表展示（进入推理的第二步时请求/进入评估的第一步时请求）
request：
```json
{   
    "operation":"get_weightlist",
    "params":{
        "algorithmID":int}
}
```
response：
```json
{   
    "operation":"get_weightlist",
    "params":{
        "weightList":[
            {"id":int,
            "name":string,
            "algorithm":string,
            "date":string,
            "score":float 
            },
            {"id":int,
            "name":string,
            "algorithm":string,
            "date":string,
            "score":float  
            }],
        "isNull":bool}
}
```


### 启动推理（点击“开始推理”时请求）
request：
```json
{   
    "operation":"start_inference",
    "params":{
        "weightID":int,
        "type":"image"或者"video"或者"stream",
        "sourceData":["String","String","String"]}
}
```
response：
```json
{   
    "operation":"start_inference",
    "params":{
        "state":int}
}
```

### 启动评估（点击“开始评估”时请求）
request：
```json
{   
    "operation":"start_val",
    "params":{
        "weightID":int}
}
```
response：
```json
{   
    "operation":"start_val",
    "params":{
        "state":int}
}
```

<!-- ### 评估排行榜展示（进入评估结果界面时请求）
request：
```json
{   
    "operation":"get_ranklist"
}
```
response：
```json
{   
    "operation":"get_ranklist",
    "weightList":[
        {"name":"string",
         "account":"string",
         "score":float 
        },
        {"name":"string",
         "account":"string",
         "score":float  
        }],
    "isNull":bool
}
``` -->












## 注意事项
1. 所有请求需要在Header中携带Token（除了注册和登录接口）
2. Token格式：`Authorization: Bearer <token>`
3. 文件上传接口的Content-Type需要设置为`multipart/form-data`
4. 所有时间格式采用ISO 8601标准
5. 分页参数从1开始计数