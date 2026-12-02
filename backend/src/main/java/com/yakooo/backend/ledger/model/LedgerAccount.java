package com.yakooo.backend.ledger.model;

import java.time.Instant;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableLogic;
import com.baomidou.mybatisplus.annotation.TableName;

@TableName("ledger_accounts")
public class LedgerAccount {

    public enum AccountType {
        CASH, DEBIT, CREDIT, EWALLET, INVEST, DEBT
    }

    @TableId(type = IdType.AUTO)
    private Long id;
    private String name;
    private AccountType type;
    private long balanceCents;
    private Long creditLimitCents;
    private Integer billingDay;
    private Integer repaymentDay;
    private Boolean includeInNetWorth;
    private String icon;
    private String color;
    private int sortOrder;
    private Instant createdAt;
    @TableLogic(value = "null", delval = "UTC_TIMESTAMP(6)")
    private Instant deletedAt;

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public AccountType getType() {
        return type;
    }

    public void setType(AccountType type) {
        this.type = type;
    }

    public long getBalanceCents() {
        return balanceCents;
    }

    public void setBalanceCents(long balanceCents) {
        this.balanceCents = balanceCents;
    }

    public Long getCreditLimitCents() {
        return creditLimitCents;
    }

    public void setCreditLimitCents(Long creditLimitCents) {
        this.creditLimitCents = creditLimitCents;
    }

    public Integer getBillingDay() {
        return billingDay;
    }

    public void setBillingDay(Integer billingDay) {
        this.billingDay = billingDay;
    }

    public Integer getRepaymentDay() {
        return repaymentDay;
    }

    public void setRepaymentDay(Integer repaymentDay) {
        this.repaymentDay = repaymentDay;
    }

    public Boolean getIncludeInNetWorth() {
        return includeInNetWorth;
    }

    public void setIncludeInNetWorth(Boolean includeInNetWorth) {
        this.includeInNetWorth = includeInNetWorth;
    }

    public String getIcon() {
        return icon;
    }

    public void setIcon(String icon) {
        this.icon = icon;
    }

    public String getColor() {
        return color;
    }

    public void setColor(String color) {
        this.color = color;
    }

    public int getSortOrder() {
        return sortOrder;
    }

    public void setSortOrder(int sortOrder) {
        this.sortOrder = sortOrder;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Instant createdAt) {
        this.createdAt = createdAt;
    }

    public Instant getDeletedAt() {
        return deletedAt;
    }

    public void setDeletedAt(Instant deletedAt) {
        this.deletedAt = deletedAt;
    }
}
