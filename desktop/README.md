# Yakooo 桌面端

Java 21 和 JavaFX 21 构建的原生任务客户端。任务先保存在本机 SQLite，连上 Spring Boot 后端后再和 MySQL 同步。

## 本机启动

在 `desktop` 目录运行 `mvn javafx:run`，或双击已安装的 `Yakooo.app`。macOS 数据库位于 `~/Library/Application Support/Yakooo/yakooo.sqlite3`。离线时可以创建、修改和完成任务，关闭应用后待同步操作会保留。

## 同步

在 `backend` 目录启动新版后端。以下命令使用本机 `yakooo` 数据库连接配置：

```sh
source ~/.config/yakooo/backend.env
mvn spring-boot:run
```

启动、保存改动及后端恢复连接时会自动同步。左下角可以查看待同步数量，也可以点「立即同步」。默认后端是 `http://127.0.0.1:8080`，使用 SSH 隧道时可以在左下角「设置」中保存地址。首次启动也可用 `YAKOOO_BACKEND_URL` 指定默认地址。

同步按实际修改的字段合并，同一字段以服务器最后处理的修改为准。若服务器已删除对应的任务或清单，应用会提示同步受阻，待同步的修改保留在 SQLite。离线完成的重复任务同步成功后生成下一次。

## 使用

- 左侧导航可切换「我的一天」「重要」「计划」和各个清单。「清单」旁的加号用于创建清单。
- 「我的一天」打开「建议」后可以把昨天未完成的任务加入今天。任务保留在原清单。
- 「计划」按逾期、今天、明天、本周和以后分组。任务行的日历按钮可快速设置到期日。没有到期日的任务按提醒日期归组。
- 在输入框输入标题后按回车创建任务。在「我的一天」或「重要」创建时会应用当前视图对应的状态。在「计划」创建时可以设置到期日。
- 选中任务可查看详情，编辑标题、备注、到期日和归属清单。任务行提供完成和标星操作，详情区提供「我的一天」和删除操作。

日期分组使用 `TASK_ZONE_ID`，默认 `Asia/Shanghai`。后端使用自定义时区时，客户端也设置相同值。

构建命令为 `mvn clean verify`。

## macOS 安装包

在 macOS 上使用带 `jpackage` 的 JDK 21，从 `desktop` 目录运行：

```sh
./package-macos.sh
```

脚本会在 `target/macos.*` 下生成 `Yakooo.app` 和 `.dmg`，并将项目 Logo 加入应用图标。打开 `.dmg` 后可把 `Yakooo.app` 拖到「应用程序」，也可直接双击生成的 `.app`。它自带 Java 运行时和 SQLite 驱动。
