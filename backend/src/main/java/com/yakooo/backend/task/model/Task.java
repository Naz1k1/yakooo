package com.yakooo.backend.task.model;

import java.time.Instant;
import java.time.LocalDate;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableLogic;
import com.baomidou.mybatisplus.annotation.TableName;

@TableName("tasks")
public class Task {

    @TableId(type = IdType.AUTO)
    private Long id;
    private Long listId;
    private String title;
    private String notes;
    private Boolean isImportant;
    private LocalDate dueDate;
    private Instant remindAt;
    private Instant completedAt;
    private int completedAtNanoRemainder;
    private String status;
    @TableLogic(value = "null", delval = "UTC_TIMESTAMP(6)")
    private Instant deletedAt;
    private int sortOrder;
    private Long recurrenceId;
    private Integer occurrenceNo;

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Long getListId() {
        return listId;
    }

    public void setListId(Long listId) {
        this.listId = listId;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public Boolean getIsImportant() {
        return isImportant;
    }

    public void setIsImportant(Boolean isImportant) {
        this.isImportant = isImportant;
    }

    public LocalDate getDueDate() {
        return dueDate;
    }

    public void setDueDate(LocalDate dueDate) {
        this.dueDate = dueDate;
    }

    public Instant getRemindAt() {
        return remindAt;
    }

    public void setRemindAt(Instant remindAt) {
        this.remindAt = remindAt;
    }

    public Instant getCompletedAt() {
        return completedAt;
    }

    public void setCompletedAt(Instant completedAt) {
        this.completedAt = completedAt;
    }

    public int getCompletedAtNanoRemainder() {
        return completedAtNanoRemainder;
    }

    public void setCompletedAtNanoRemainder(int completedAtNanoRemainder) {
        this.completedAtNanoRemainder = completedAtNanoRemainder;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public Instant getDeletedAt() {
        return deletedAt;
    }

    public void setDeletedAt(Instant deletedAt) {
        this.deletedAt = deletedAt;
    }

    public int getSortOrder() {
        return sortOrder;
    }

    public void setSortOrder(int sortOrder) {
        this.sortOrder = sortOrder;
    }

    public Long getRecurrenceId() {
        return recurrenceId;
    }

    public void setRecurrenceId(Long recurrenceId) {
        this.recurrenceId = recurrenceId;
    }

    public Integer getOccurrenceNo() {
        return occurrenceNo;
    }

    public void setOccurrenceNo(Integer occurrenceNo) {
        this.occurrenceNo = occurrenceNo;
    }
}
