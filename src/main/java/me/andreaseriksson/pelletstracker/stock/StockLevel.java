package me.andreaseriksson.pelletstracker.stock;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import me.andreaseriksson.pelletstracker.user.AppUser;

import java.time.LocalDate;
import java.util.Objects;

/**
 * The stock of an {@link AppUser} as the user says it is at the end of a day, e.g. after throwing out
 * wet sacks. The frontend counts the balance from the latest one instead of from the first delivery.
 */
@Entity
@Table(name = "stock_levels")
public class StockLevel {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(nullable = false, updatable = false)
    private Long id;

    @Column(name = "level_date", nullable = false)
    @JsonFormat(pattern = "yyyy-MM-dd")
    private LocalDate date;

    /** Kilograms left in the stock */
    @Column(name = "amount_kg", nullable = false)
    private Integer amountKg;

    /** Why the stock was changed, e.g. "3 blöta säckar"; may be null */
    @Column(length = 200)
    private String note;

    @JsonIgnore
    @ManyToOne
    @JoinColumn(name = "user_id", nullable = false)
    private AppUser user;

    public StockLevel() {}

    public StockLevel(LocalDate date, Integer amountKg, String note, AppUser user) {
        this.setDate(date);
        this.amountKg = amountKg;
        this.note = note;
        this.user = user;
    }

    public Long getId() {
        return id;
    }

    public LocalDate getDate() {
        return date;
    }

    public void setDate(LocalDate date) {
        this.date = Objects.requireNonNull(date, "date must not be null");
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

    public AppUser getUser() {
        return user;
    }

    @Override
    public String toString() {
        return String.format("StockLevel{id=%s, date=%s, amountKg=%s}", id, date, amountKg);
    }
}
