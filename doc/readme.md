# 算法展示平台前端项目

## 项目概况
本项目是一个基于Vue的算法展示平台前端界面，主要包含以下功能模块：
- 用户认证：登录和注册功能
- 数据仓库：数据管理和存储
- 训推管理：算法训练和推理管理
- 能力评估：算法性能评估

## 目录结构
```
├── doc/                    # 项目文档
│   ├── readme.md           # 项目说明文档
│   ├── progress.md         # 开发进度文档
│   ├── api.md              # API接口文档
│   └── dictionary.md       # 数据字典文档
├── src/                    # 源代码
│   ├── api/                # API接口
│   ├── assets/             # 静态资源
│   ├── components/         # 公共组件
│   │   └── layout/         # 布局组件
│   ├── router/             # 路由配置
│   ├── store/              # 状态管理
│   ├── views/              # 页面组件
│   │   ├── auth/           # 认证相关页面
│   │   ├── dataWarehouse/  # 数据仓库页面
│   │   ├── training/       # 训推管理页面
│   │   └── evaluation/     # 能力评估页面
│   ├── App.vue             # 根组件
│   └── main.js             # 入口文件
├── public/                 # 公共资源
└── package.json            # 项目配置
```

## 技术选型
- 前端框架：Vue 3
- 构建工具：Vite
- 路由管理：Vue Router
- 状态管理：Vuex/Pinia
- UI组件库：Element Plus
- HTTP客户端：Axios
- 代码规范：ESLint + Prettier

## 启动命令
```bash
# 安装依赖
npm install

# 开发环境启动
npm run dev

# 生产环境构建
npm run build

# 预览生产环境
npm run preview
```

## 浏览器支持
- Chrome >= 64
- Firefox >= 63
- Safari >= 12
- Edge >= 79

## 开发团队
- 前端开发团队

## 版本控制
- 使用Git进行版本控制
- 遵循语义化版本规范