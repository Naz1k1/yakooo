package com.yakooo.backend.task.model;

import java.time.LocalDate;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;

@TableName("task_recurrences")
public class TaskRecurrence {

    public enum Frequency {
        DAILY, WEEKDAYS, WEEKLY, MONTHLY, YEARLY
    }

    @TableId(type = IdType.AUTO)
    private Long id;
    private Frequency frequency;
    private int intervalCount;
    private LocalDate anchorDate;
    private String ruleDetails;

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Frequency getFrequency() {
        return frequency;
    }

    public void setFrequency(Frequency frequency) {
        this.frequency = frequency;
    }

    public int getIntervalCount() {
        return intervalCount;
    }

    public void setIntervalCount(int intervalCount) {
        this.intervalCount = intervalCount;
    }

    public LocalDate getAnchorDate() {
        return anchorDate;
    }

    public void setAnchorDate(LocalDate anchorDate) {
        this.anchorDate = anchorDate;
    }

    public String getRuleDetails() {
        return ruleDetails;
    }

    public void setRuleDetails(String ruleDetails) {
        this.ruleDetails = ruleDetails;
    }
}
