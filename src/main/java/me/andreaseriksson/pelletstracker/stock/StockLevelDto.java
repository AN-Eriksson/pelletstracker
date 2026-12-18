package me.andreaseriksson.pelletstracker.stock;

import com.fasterxml.jackson.annotation.JsonFormat;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

/**
 * Body of POST and PUT /api/stock-levels: kilograms left at the end of the date, and an optional note.
 */
public class StockLevelDto {

    @NotNull(message = "date must not be null")
    @JsonFormat(pattern = "yyyy-MM-dd")
    private LocalDate date;

    @Min(0)
    @NotNull(message = "amountKg must not be null")
    private Integer amountKg;

    @Size(max = 200)
    private String note;

    public LocalDate getDate() {
        return date;
    }

    public void setDate(LocalDate date) {
        this.date = date;
    }

    public Integer getAmountKg() {
        return amountKg;
    }

    public void setAmountKg(Integer amountKg) {
        this.amountKg = amountKg;
    }

    public String getNote() {
        return note;
    }

    public void setNote(String note) {
        this.note = note;
    }

    /** The note trimmed, or null when blank */
    String cleanNote() {
        return note == null || note.isBlank() ? null : note.strip();
    }
}
