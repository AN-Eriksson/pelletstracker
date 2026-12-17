package me.andreaseriksson.pelletstracker.pellet;

import me.andreaseriksson.pelletstracker.exception.CsvImportException;
import me.andreaseriksson.pelletstracker.user.AppUser;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PelletImportServiceTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 1, 10);
    // 1 Jan: new, 2 Jan: 32 kg → 16 kg, 3 Jan: unchanged
    private static final String CSV = "2026-01-01;1\r\n2026-01-02;1\r\n2026-01-03;2\r\n";

    @Mock
    private PelletRepository pelletRepository;

    @InjectMocks
    private PelletImportService service;

    private AppUser user;
    private PelletEntry changed;
    private PelletEntry same;
    private PelletEntry outsideFile;

    @BeforeEach
    void setUp() {
        user = new AppUser();
        user.setUsername("testuser");
        changed = new PelletEntry(LocalDate.of(2026, 1, 2), 32);
        same = new PelletEntry(LocalDate.of(2026, 1, 3), 32);
        outsideFile = new PelletEntry(LocalDate.of(2026, 1, 5), 48);
        when(pelletRepository.findByUser(user)).thenReturn(new ArrayList<>(List.of(changed, same, outsideFile)));
    }

    @Test
    void preview_countsWithoutChangingOrSavingAnything() {
        ImportSummary summary = service.preview(user, CSV, TODAY);

        assertEquals(new ImportSummary(3, LocalDate.of(2026, 1, 1), LocalDate.of(2026, 1, 3), 64, 1, 1, 1, List.of()),
                summary);
        assertEquals(32, changed.getAmountKg());
        verify(pelletRepository, never()).saveAll(any());
    }

    @Test
    @SuppressWarnings("unchecked")
    void importCsv_createsNewDaysAndReplacesChangedOnes_leavingOthersAlone() {
        ImportSummary summary = service.importCsv(user, CSV, TODAY);

        ArgumentCaptor<List<PelletEntry>> saved = ArgumentCaptor.forClass(List.class);
        verify(pelletRepository).saveAll(saved.capture());
        List<PelletEntry> entries = saved.getValue();

        assertEquals(2, entries.size());
        assertSame(changed, entries.get(0));
        assertEquals(16, changed.getAmountKg());
        assertEquals(LocalDate.of(2026, 1, 1), entries.get(1).getDate());
        assertEquals(16, entries.get(1).getAmountKg());
        assertSame(user, entries.get(1).getUser());
        assertEquals(32, same.getAmountKg());
        assertEquals(48, outsideFile.getAmountKg());
        assertEquals(1, summary.created());
        assertEquals(1, summary.updated());
    }

    @Test
    void importCsv_withProblems_savesNothing() {
        CsvImportException ex = assertThrows(CsvImportException.class,
                () -> service.importCsv(user, "2026-01-01;1\n2026-01-02;x\n", TODAY));

        assertEquals(List.of("rad 2: \"x\" är inget antal säckar"), ex.getProblems());
        assertEquals(32, changed.getAmountKg());
        verify(pelletRepository, never()).saveAll(any());
    }

    @Test
    void fileWithoutRows_isAProblem() {
        ImportSummary summary = service.preview(user, "Datum;Säckar\n", TODAY);

        assertEquals(List.of(PelletImportService.NO_ROWS), summary.errors());
        assertTrue(summary.from() == null && summary.days() == 0);
        assertThrows(CsvImportException.class, () -> service.importCsv(user, "Datum;Säckar\n", TODAY));
    }
}
