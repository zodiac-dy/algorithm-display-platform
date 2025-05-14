# 数据字典文档

## 用户相关

### 用户信息
| 字段名 | 类型 | 必填 | 描述 |
|--------|------|------|------|
| userId | string | 是 | 用户唯一标识 |
| username | string | 是 | 用户名 |

| password | string | 是 | 密码（加密存储） |
| createTime | datetime | 是 | 创建时间 |
| lastLoginTime | datetime | 否 | 最后登录时间 |

## 数据仓库相关
### 数据集信息
| 字段名 | 类型 | 必填 | 描述 |
|--------|------|------|------|
| datasetId | string | 是 | 数据集唯一标识 |
| name | string | 是 | 数据集名称 |
| description | string | 否 | 数据集描述 |
| attribute | string | 是 | 数据集类型 |
| size | number | 是 | 数据集大小（字节） |
| lastModified | datetime | 是 | 最后修改时间 |
| status | string | 是 | 数据集状态 |
| progress | number | 是 | 数据集处理进度（0-100） |
| createTime | datetime | 是 | 创建时间 |
| creator | string | 是 | 创建者ID |

## 训推管理相关

### 训练任务
| 字段名 | 类型 | 必填 | 描述 |
|--------|------|------|------|
| taskId | string | 是 | 任务唯一标识 |
| name | string | 是 | 任务名称 |
| datasetId | string | 是 | 使用的数据集ID |
| modelType | string | 是 | 模型类型 |
| status | string | 是 | 任务状态 |
| progress | number | 是 | 训练进度（0-100） |
| params | object | 是 | 训练参数 |
| startTime | datetime | 是 | 开始时间 |
| endTime | datetime | 否 | 结束时间 |
| creator | string | 是 | 创建者ID |

### 推理任务
| 字段名 | 类型 | 必填 | 描述 |
|--------|------|------|------|
| taskId | string | 是 | 任务唯一标识 |
| name | string | 是 | 任务名称 |
| modelId | string | 是 | 使用的模型ID |
| datasetId | string | 是 | 推理数据集ID |
| status | string | 是 | 任务状态 |
| progress | number | 是 | 推理进度（0-100） |
| startTime | datetime | 是 | 开始时间 |
| endTime | datetime | 否 | 结束时间 |
| creator | string | 是 | 创建者ID |

## 能力评估相关

### 评估报告
| 字段名 | 类型 | 必填 | 描述 |
|--------|------|------|------|
| reportId | string | 是 | 报告唯一标识 |
| taskId | string | 是 | 关联的任务ID |
| metrics | object | 是 | 评估指标 |
| analysis | object | 是 | 分析结果 |
| createTime | datetime | 是 | 创建时间 |
| creator | string | 是 | 创建者ID |

### 评估指标
| 字段名 | 类型 | 必填 | 描述 |
|--------|------|------|------|
| accuracy | number | 是 | 准确率 |
| precision | number | 是 | 精确率 |
| recall | number | 是 | 召回率 |
| f1Score | number | 是 | F1分数 |
| auc | number | 否 | AUC值 |
| latency | number | 是 | 延迟（毫秒） |
| throughput | number | 是 | 吞吐量 |

## 枚举值定义

### 任务状态
| 值 | 描述 |
|------|------|
| PENDING | 等待中 |
| RUNNING | 运行中 |
| COMPLETED | 已完成 |
| FAILED | 失败 |
| CANCELLED | 已取消 |

### 数据集类型
| 值 | 描述 |
|------|------|
| IMAGE | 图像数据 |
| TEXT | 文本数据 |
| AUDIO | 音频数据 |
| VIDEO | 视频数据 |
| STRUCTURED | 结构化数据 |