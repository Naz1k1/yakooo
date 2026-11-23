# backend

基于 Spring Boot 4.1.0 的 Java 后端，需要 JDK 21 和 Maven 3.6.3 或更高版本。运行 `mvn -v` 可以确认 Maven 使用的是 JDK 21。

## 构建和启动

从工作区根目录执行：

```sh
cd backend
mvn verify
mvn spring-boot:run
```

## 健康检查

应用默认监听 8080 端口。启动后请求 `GET /api/health`。

```sh
curl -fsS http://localhost:8080/api/health
```

预期响应为 `{"status":"UP"}`。
