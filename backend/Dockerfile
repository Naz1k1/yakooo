FROM maven:3.9.9-eclipse-temurin-21 AS builder

WORKDIR /workspace

ARG MAVEN_MIRROR=""
RUN if [ -n "$MAVEN_MIRROR" ]; then \
      mkdir -p /root/.m2 && \
      printf '<settings><mirrors><mirror><id>custom</id><mirrorOf>*</mirrorOf><url>%s</url></mirror></mirrors></settings>\n' "$MAVEN_MIRROR" > /root/.m2/settings.xml; \
    fi

# 先缓存 Maven 依赖以加速后续代码变更构建
COPY pom.xml .
RUN mvn -B -DskipTests dependency:go-offline

COPY src ./src
RUN mvn -B -DskipTests package && cp target/*.jar app.jar

FROM eclipse-temurin:21-jre-alpine

WORKDIR /app

RUN apk add --no-cache curl tzdata

COPY --from=builder /workspace/app.jar /app/app.jar

EXPOSE 8080

HEALTHCHECK --interval=10s --timeout=5s --retries=12 --start-period=35s \
  CMD curl -fsS http://127.0.0.1:8080/api/health || exit 1

ENTRYPOINT ["sh", "-c", "exec java ${JAVA_OPTS:--Xms128m -Xmx512m} -jar /app/app.jar"]
