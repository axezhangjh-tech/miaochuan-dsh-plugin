# 秒穿AI 视频换装 · DeepSeek Harness 插件

[![Listed on dsh-plugin.org](https://dsh-plugin.org/badges/listed.svg)](https://dsh-plugin.org/plugins/axezhangjh-tech/miaochuan-dsh-plugin)

在 DeepSeek Harness（DSH）里直接用秒穿AI 视频换装：给一段视频，选一件衣服换上，拿回成片。不用重拍，不用抠图。

> DSH 插件市场（设置 → 插件市场）由社区 DSH Plugin Hub（dsh-plugin.org）运营，与 DeepSeek AI 无隶属关系。本插件由秒穿AI 官方维护。
>
> 本项目授权 [DSH Plugin](https://dsh-plugin.org/) 收录本仓库，并在该站展示插件信息。

## 安装

```sh
dsh plugin --profile web add miaochuan-dsh-plugin
```

也可以从 GitHub 安装：`dsh plugin --profile web add github:axezhangjh-tech/miaochuan-dsh-plugin`。

装完重启 DSH。

## 配置 API Key

插件用你的秒穿AI API Key 鉴权（`mk_` 开头）。获取方式：登录 [miaochuan.shop](https://miaochuan.shop) →「我的积分」页生成 API Key（只显示一次，请妥善保存）。

填入方式（二选一）：

1. DSH 网页端打开插件设置，填写 `apiKey`；或
2. 在你的 profile 配置 `~/.dsh/profiles/web/cordis.patch.yml` 里覆盖这一行（重启 DSH 生效）：

```yaml
- id: miaochuan
  name: miaochuan-dsh-plugin
  config:
    apiKey: 'mk_你的密钥'
```

未填 Key 时工具会直接报错提示，未配置不会扣费。

## 四个工具

| 工具 | 说明 |
| ---- | ---- |
| `list_garments` | 列出 15 件内置服装（编号、名称、类目、价格、图片链接），可按类目过滤 |
| `video_tryon` | 提交视频换装，立即返回 `job_id`（异步，不等完成） |
| `get_tryon_status` | 按 `job_id` 查进度，完成后返回成片链接（24 小时内有效，无需登录） |
| `get_balance` | 查积分余额，以及戏服免费是否已用过 |

典型流程：`list_garments` 按名字找 `garment_id` → `video_tryon` 提交 → `get_tryon_status` 轮询到 completed → 把成片链接给用户。详细用法见 `skills/miaochuan/SKILL.md`。

## 计费与规则

- 视频换装 60 积分/秒（1 积分 = ¥0.01），按视频时长向上取整；15 秒视频 900 积分。
- 每个账号首次戏服换装免费（神奇女侠、女武神、女雷神、美少女战士、猫女 5 件）。
- 余额不足时提交会失败，提示先充值（秒穿AI「我的积分」页）。
- 视频要求：公开链接、MP4、≤15 秒、≤100MB。超过 15 秒的视频先截一段。
- 实时试衣（打开摄像头秒换上身）和换角色不在插件里，只能在秒穿AI 网页端用。插件只做异步视频换装。
- 带明显版权的形象（如钢铁侠战甲）会被模型方拦截，提交会被拒绝且不扣积分。

## 兼容性

- 需要 DeepSeek Harness `>= 0.2.3-alpha.3 < 0.3.0`。DSH 仍是开发者预览，插件 API 可能随版本变；本插件按 0.2.3-alpha.3 的插件 API（`defineTool` / `Config` / bundle 格式）编写，工具已对 miaochuan.shop 实测通过。
- Node.js 22.19+ 或 24+（DSH 的要求）。

## 许可证

专有许可证，见 [LICENSE](LICENSE)：源代码仅供查看与审计，禁止复制、修改、分发与商用。本插件不是开源软件。
