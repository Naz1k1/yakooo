# backend

基于 Spring Boot 4.1.0 的 Java 后端，需要 JDK 21 和 Maven 3.6.3 或更高版本。运行 `mvn -v` 可以确认 Maven 使用的是 JDK 21。任务数据存储在 MySQL 8.4 中，由 MyBatis-Plus 访问。

## 初始化数据库

在 MySQL 中创建空库：

```sql
CREATE DATABASE yakooo CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
```

给应用的数据库账号授予该库的建表和读写权限。启动时 Flyway 会执行迁移并加入默认「任务」清单。

| 环境变量 | 用途 | 默认值 |
|---|---|---|
| `DB_URL` | MySQL JDBC URL | `jdbc:mysql://127.0.0.1:3306/yakooo` |
| `DB_USERNAME` | 数据库账号 | `yakooo` |
| `DB_PASSWORD` | 数据库密码 | 空 |
| `TASK_ZONE_ID` | 计算「我的一天」和重复任务提醒的本地时区 | `Asia/Shanghai` |

到期日和「我的一天」使用日历日期。提醒、完成和删除时间按 UTC 保存。重复任务需要到期日，完成后从本次到期日推算下一次。每月或每年重复遇到短月时使用该月最后一天，后续月份继续使用最初的日期锚点。

## 构建和启动

从工作区根目录执行。在启动前，将 `DB_PASSWORD` 设为实际的数据库密码。

```sh
cd backend
mvn verify
mvn spring-boot:run
```

## 桌面端同步

新版后端首次启动时，Flyway V2 会在原库建立同步标识和操作回执表。桌面端通过 `GET /api/v1/sync/snapshot` 下载清单和任务，通过 `POST /api/v1/sync/mutations` 上传 SQLite 中的待同步操作。同一数据库的同步标识和回执应随 MySQL 一起备份。

## 健康检查

应用默认监听 8080 端口。启动后请求 `GET /api/health`。

```sh
curl -fsS http://localhost:8080/api/health
```

预期响应为 `{"status":"UP"}`。
