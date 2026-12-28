# 2026-12-28 美德少年功能完整性对照 / 回归清单

需求：不能因为一次改版漏掉旧入口或旧业务；正式和演示必须区分状态。用户不需要替开发验收。测试只在虚构数据空间；正式业务既有记录不可覆盖。所有正式上线必须保留既有身份权限、匿名不公开姓名、不直接将真实儿童数据传给外部AI。

| 功能 | 当前证据 | 状态 |
|---|---|---|
| 正式首页与登录入口；页底志愿者、工作人员及内部演示 | 正式实际HTML核对；演示实际浏览器未登录首页、点榜弹登录、家长注册直接进入，不再二选 | 已上线/演示实测 |
| 演示注册（手机号测试、0012，旧六位兼容）、默认芽芽头像 | 虚构新家庭完整创建并进入成长空间 | 已实测 |
| 家庭积分欢迎10、签到10；明细、兑换20、取消返还 | 浏览器余额20→0→20，两个原始明细 | 已实测 |
| 家庭二维码和志愿者签到双端反馈 | 真实两个独立浏览器页面，家长展示会员码、志愿者输入编号、家长自动弹签到成功并显示红组 | 已实测（同一浏览器演示库） |
| 二维码通用扫码打开真实网页；网页内二维码解码/旧编号兼容 | 正式与演示六页部署52261059573；发现演示构建标识DEMO=false会误往正式入口，独立路径修正76b0b279正在部署；实体手机镜头未验 | 正式已上线，演示修正待复验 |
| 家长活动照片；志愿者上传；工作人员审核 | 三端实图：自制纯图形测试图、通过后家长打开同图；正式入口上线，真实数据上传受监护人有效授权/独立访问限制 | 演示实测、正式发布回读 |
| 志愿者三岗位筛选；本组名单与照片；本人可调整；每组2带队 | 浏览器 lead→sign→stall；正式隔离CI52259456571及发布52259667492；确认或产生业务记录后正式锁，同组最多2名，不扩大跨组权限 | 已上线/演示实测 |
| 志愿者服务积分；后台确认仅影响指定人、不能重复，个人钱包、兑换 | 演示真实API用虚构数据测试，历史11分实际显示；正式原公式在旧功能回归用例中通过；不再固定5 | 已上线/模拟验收 |
| 摊位收款、退款、积分核销 | 现场摆摊2元虚构收款→工作人员同笔标已退款，模拟API校验与后台UI一致；无真实资金操作 | 已实测 |
| 单人、多人公益积分录入及冲正 | 正式发布52260388471，正式隔离测试52260119427；演示实际勾两位各+2，流水分别出现，冲正均留记录 | 已实测 |
| 个人报告、本场至少两套模板、六维、积分及组别、建议 | 正式发布52258620353；真实演示家长读到最新报告，结构含日期、模板、25分、六维、红组、建议及结束话 | 已实测 |
| 报告助手批处理，初审→匿名导出→外部AI→导入→指定终审→统一发布 | 演示真实下载、已脱敏文件检查、导入、终审勾选确认、家长读取新报告；正式经过隔离数据库验证，匿名/旧函数不可读。正式真实用户内容需在下载前人工审查。 | 已上线/演示实测 |
| 发布后文案不得附加重复套话 | 发现家长渲染时重复“点赞”与引语，修复425b9b3/52261277251全6页发布 | 已上线，待实际刷新家长核验 |
| 工作人员模糊搜索注册用户名及姓名 | 演示搜索小林确认；正式隔离库测试已包含未分配账户、排除家长，正式上线 | 已上线/模拟及演示验收 |
| 活动与后台演示初始记录 | 默认一进行一结束、各6虚构儿童/15志愿者；测试账号新增数据是测试浏览器，不改默认种子 | 已核 |
| 历史榜数据 | 27名、2活动、27条记录、477.9分原数据匹配；匿名接口401；历史仍不按姓名强行关联真实账号 | 12/28已验 |
| 往期精彩 | 9/6、10/7两场实际历史文本，正式和演示一致，仍可扩展新的真实历史（不可虚构） | 基础通过，待扩充 |
| 短信实际注册、已注册用户登录、志愿者自行注册 | 运营商未完成报备；腾讯CloudBase用户名密码不能单独注册，要求短信或邮箱验证码。用户已决定手机号优先，等短信成功再联调真实志愿者注册。绝不在正式库用固定码 | 阻塞，非删除 |
| 芽芽AI对话、FAQ跳转 | 静态FAQ/跳转已发布；报告不依赖易到期的站内AI；真实对话免费额度与演示开放时限仍应检查 | 部分，禁止付费或公开无限消耗 |
| 移动端通用和 Surface Duo | 旧版本存在响应式验收规范；此次发布需要再次验证320/390/768/1440及Duo折叠，不以桌面图替代 | 待验 |
| 旧内存原型：群码/负责人群入口、临时参与者全量工作记录桥接、照片分级/回收站、自注册志愿者 | 照片分级和临时登记/关联申请入口仍在；完整临时人员原记录桥接和群码、可恢复回收站需与现有正式隐私/访问政策核对，不能把原型当已生产部署。 | 待进一步验收和补齐 |

本次不以入口存在当功能验收；跨端变动以后应运行固定回归套件，包括旧功能、角色/孩子身份数据隔离、真实公开路径、手机与微信/系统扫二维码。正式生产迁移按逐次独立事务、原始历史数据指纹、权限、隔离Postgres测试、版本回读执行。

## 17:36–17:40 CST — follow-up exhaustive old-feature comparison

| Historical requirement and evidence | Staff/volunteer/family verification | Release status/rollback point |
|---|---|---|
| V15 organizer + activity group QR | Real Chrome: staff uploads synthetic QR, assigned volunteer sees automatic group dialog and reopens; parent read/volunteer write denied. | `2f9b224` / 52265158161 success, prior `0978e1d`; live paths and demo read back. |
| V18/V20 temporary participant record bridging | Isolated PG links by immutable code after independent verification, staged points/observations/sale transfer atomically, no unreviewed report exposed; demo VM end-to-end, actual staff/volunteer entry deployed. Do not capture photos of unverified participants. | `c10f2c4` / 52265858405 success, candidate 52265640778. Prior `2f9b224`. |
| V15 photo recycle bin, reversible rejection distinguished from actual deletion/withdrawal | Demo VM and real Chrome upload/review/recycle/restore; isolated PG returned photo inaccessible to parent, restore re-review, actual consent withdrawal deletes bytes. | `c10f2c4` / 52265858405 success. |
| V8–V11, V28 family growth observation history and direct six values | Real browser tested family profile with 6 visible values, select dimension and multiple history records; 18 width/role combinations passed 320/390/540/768/1116/1440, no horizontal overflow. Actual child school/admin history remains private. | `c10f2c4` / 52265858693 success. Physical Duo and phone camera remain unverified. |
| 12/28 explicit optional actual team/individual rank | Isolated test staff only, integer, optional clear, other role cannot change, preserved through resubmission; batch final review and published family report render real ranks only. | `2e72dde` / 52266677347 success. |
| V15 photo type/single and group portraits, scene shots, group/children tags and original quality threshold | Isolated PG 52267625738 passed 14 synthetic shots, one group grade counted once, 2 single +2 tagged group and group minimum max(10,2×authorized children), photo reward, dedupe, whole group photo revocation when one child withdraws; actual Chromium staff/volunteer group upload, moderation, group counts, recycle/restore, 18 width combinations passed. Scene photos explicitly no identifiable people. | Candidate `ae9a56e` verified; deployed `4ce3b32` / 52267904643 success, exact origin and public routes verified. Historical photo and attendance data preserved, service balances fingerprint unchanged. |

### Remaining constraints and functional differences
- Public-facing historical data independent from real member identity, anonymized unauth ranking unchanged; current report past activities only verified records. 17:40 freshly queried Tencent signature 744968: status unavailable, both verification/notification and marketing carrier filings pending; formal SMS operator review still blocks actual phone login/self-registration; not a software-regression claim. Do not bypass with demo codes.
- Formal capture authorization is separate from viewing/publishing. Need reduce repetitive event-specific consent with explicit optional persistent preference and withdrawal, not unconditional capture. Until implemented, do not claim it is fully streamlined. Old professional external expert advice may not be treated as ordinary volunteer assessment.
- True AI chat: fresh 17:41 Tencent TokenHub Guangzhou console shows hy4-flash 99.8% remaining, two other free models 100%, all paid models disabled (0 enabled), free pack expiry 2027-12-24. `POST /yaya-chat-api` demo returns 403 “演示已结束” despite available quota; investigate existing function expiry safely without logging credentials. No paid usage or unbounded anonymous access. Physical phone camera, domestic mobile network and Duo hinge not proven by Chromium viewport check.
- The patches use current live page as input; durable repository has candidate source and workflows, not a full canonical rebuilt production page. Before rebuilding from older source, reconcile all final patches and run regression tests. Do not redeploy a stale bundle or strip markers. Keep this table and exact successful deployment run as release evidence.

17:55 CST live final marker check: formal and demo staff/volunteer pages all contain event-group, temp/photo recovery, report ranks, classified photo and QR web-link markers; demo API contains all four backend markers, as expected QR is a UI feature; family home on both portals contains growthExperiences. Actual response /yaya-chat-api demo 403 despite date-only `$LATEST` source update; read-only CI 52270261871 confirmed default alias latest100, exact code SHA reversibility. Immutable-version rollout 7e80acb in progress; must verify real reply and normal anonymous 401 before claiming restored. Free model TokenHub paid toggle remains disabled.
