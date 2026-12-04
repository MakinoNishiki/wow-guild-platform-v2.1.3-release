# Spec Delta

## Purpose

让超管上传字体、图片与自包含模型时能看到准确进度和处理结果，通过文件真实性、大小、引用及存储边界检查，确保失败任务能够恢复且不会影响已经发布的前台资源。

## ADDED Requirements

### Requirement: Bounded resumable uploads

系统 SHALL 采用有限大小的分片接收文件，任务绑定发起账号与预期指纹，展示真实已收字节；中断后可查询和恢复，取消不改变已发布目录。

#### Scenario: Repeated chunk after interruption
- **WHEN** 上传中断后客户端重传已经确认的相同分片
- **THEN** 系统校验后复用该分片，进度不重复累加，最终文件大小和指纹一致。

#### Scenario: Inconsistent or unauthorized chunk
- **WHEN** 另一账号提交任务分片，或相同序号的分片内容发生变化
- **THEN** 拒绝该请求并保留可诊断原因，不混入已接收内容。

### Requirement: Validate actual contents and storage boundaries

系统 MUST 检查真实类型、完整结构、大小、指纹及解码预算，仅接收支持的字体、PNG与自包含 GLB；文件路径由服务端生成，不允许外部引用或上传可执行脚本。

#### Scenario: Misleading filename or external model reference
- **WHEN** 文件扩展名与真实内容不符，或 GLB 引用外部文件、网络资源
- **THEN** 文件不能进入可发布状态，并显示具体校验原因。

#### Scenario: Path traversal or oversized image
- **WHEN** 文件名包含路径穿越字符，或 PNG 超出大小/像素/解码预算
- **THEN** 不得写出受限工作区；超限内容被拒绝且原有资源保持可用。

### Requirement: Durable bounded processing

系统 SHALL 持久化处理状态、输入摘要、重试结果与任务租约；处理进程使用限定目录、并发、时间和磁盘预算，草稿文件 MUST 不经公共静态目录暴露。

#### Scenario: Worker restarts during processing
- **WHEN** 字体或模型任务执行时进程重启
- **THEN** 系统回收过期租约并按既定输入安全恢复，不重复发布，不丢失已保存资料。

#### Scenario: Processing fails or disk reserve is insufficient
- **WHEN** 处理超时、依赖缺失或可用空间不足
- **THEN** 明确显示失败/拒绝原因及重试条件，不能显示“处理完成”或“已上线”，旧活动版本继续服务。
