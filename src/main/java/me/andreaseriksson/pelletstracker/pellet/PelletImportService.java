package me.andreaseriksson.pelletstracker.pellet;

import me.andreaseriksson.pelletstracker.exception.CsvImportException;
import me.andreaseriksson.pelletstracker.user.AppUser;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.SortedMap;
import java.util.TreeMap;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Imports consumption from CSV (see {@link ConsumptionCsvReader}) for one user. A date that already has an
 * entry gets the file's amount (replaced, not added as when logging), so importing the same file twice
 * changes nothing the second time. Entries on dates the file does not mention are left alone.
 */
@Service
public class PelletImportService {

    private static final Logger logger = LoggerFactory.getLogger(PelletImportService.class);

    static final String NO_ROWS = "Hittade inga rader med datum (ÅÅÅÅ-MM-DD) och antal säckar";

    private final PelletRepository pelletRepository;

    public PelletImportService(PelletRepository pelletRepository) {
        this.pelletRepository = pelletRepository;
    }

    /** What importing the file would change; saves nothing. Problems in the file are in the summary */
    @Transactional(readOnly = true)
    public ImportSummary preview(AppUser user, String csv, LocalDate today) {
        return plan(user, csv, today).summary();
    }

    /**
     * Saves the file's amounts in one transaction.
     *
     * @throws CsvImportException if the file has problems (nothing is saved then)
     */
    @Transactional
    public ImportSummary importCsv(AppUser user, String csv, LocalDate today) {
        Plan plan = plan(user, csv, today);
        if (!plan.summary().errors().isEmpty()) {
            throw new CsvImportException(plan.summary().errors());
        }

        List<PelletEntry> toSave = new ArrayList<>();
        for (PelletEntry entry : plan.toUpdate()) {
            entry.setAmountKg(plan.kgByDate().get(entry.getDate()));
            toSave.add(entry);
        }
        for (Map.Entry<LocalDate, Integer> day : plan.toCreate().entrySet()) {
            PelletEntry entry = new PelletEntry(day.getKey(), day.getValue());
            entry.setUser(user);
            toSave.add(entry);
        }
        pelletRepository.saveAll(toSave);

        logger.info("CSV import for {}: {} created, {} updated, {} unchanged", user.getUsername(),
                plan.summary().created(), plan.summary().updated(), plan.summary().unchanged());
        return plan.summary();
    }

    /** Only computed: the entries in toUpdate still have their old amount, so a preview changes nothing */
    private record Plan(ImportSummary summary, SortedMap<LocalDate, Integer> kgByDate,
                        SortedMap<LocalDate, Integer> toCreate, List<PelletEntry> toUpdate) {
    }

    private Plan plan(AppUser user, String csv, LocalDate today) {
        ConsumptionCsvReader.Result read = ConsumptionCsvReader.read(csv, today);
        SortedMap<LocalDate, Integer> kgByDate = read.kgByDate();
        List<String> errors = read.errors();
        if (errors.isEmpty() && kgByDate.isEmpty()) {
            errors = List.of(NO_ROWS);
        }

        Map<LocalDate, PelletEntry> existing = pelletRepository.findByUser(user).stream()
                .collect(Collectors.toMap(PelletEntry::getDate, Function.identity()));

        SortedMap<LocalDate, Integer> toCreate = new TreeMap<>();
        List<PelletEntry> toUpdate = new ArrayList<>();
        int unchanged = 0;
        for (Map.Entry<LocalDate, Integer> day : kgByDate.entrySet()) {
            PelletEntry entry = existing.get(day.getKey());
            if (entry == null) {
                toCreate.put(day.getKey(), day.getValue());
            } else if (!entry.getAmountKg().equals(day.getValue())) {
                toUpdate.add(entry);
            } else {
                unchanged++;
            }
        }

        ImportSummary summary = new ImportSummary(
                kgByDate.size(),
                kgByDate.isEmpty() ? null : kgByDate.firstKey(),
                kgByDate.isEmpty() ? null : kgByDate.lastKey(),
                kgByDate.values().stream().mapToLong(Integer::longValue).sum(),
                toCreate.size(),
                toUpdate.size(),
                unchanged,
                errors);
        return new Plan(summary, kgByDate, toCreate, toUpdate);
    }
}
