package me.andreaseriksson.pelletstracker.stock;

import me.andreaseriksson.pelletstracker.exception.ConflictException;
import me.andreaseriksson.pelletstracker.exception.ResourceNotFoundException;
import me.andreaseriksson.pelletstracker.user.AppUser;
import me.andreaseriksson.pelletstracker.user.AppUserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.core.Authentication;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDate;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class StockLevelControllerTest {

    private static final LocalDate DATE = LocalDate.of(2026, 12, 14);

    @Mock
    private StockLevelRepository stockLevelRepository;

    @Mock
    private AppUserRepository appUserRepository;

    @Mock
    private Authentication authentication;

    @InjectMocks
    private StockLevelController controller;

    private AppUser testUser;

    @BeforeEach
    void setUp() {
        testUser = new AppUser();
        testUser.setUsername("testuser");
        when(authentication.getName()).thenReturn("testuser");
        when(appUserRepository.findByUsername("testuser")).thenReturn(Optional.of(testUser));
    }

    private static StockLevelDto dto(LocalDate date, int amountKg, String note) {
        StockLevelDto dto = new StockLevelDto();
        dto.setDate(date);
        dto.setAmountKg(amountKg);
        dto.setNote(note);
        return dto;
    }

    private static StockLevel level(long id, LocalDate date, int amountKg) {
        StockLevel level = new StockLevel(date, amountKg, null, null);
        ReflectionTestUtils.setField(level, "id", id);
        return level;
    }

    @Test
    void set_shouldSaveLevelOwnedByCurrentUser() {
        when(stockLevelRepository.findByDateAndUser(DATE, testUser)).thenReturn(Optional.empty());
        when(stockLevelRepository.save(any(StockLevel.class))).thenAnswer(invocation -> invocation.getArgument(0));

        controller.set(dto(DATE, 368, "  3 blöta säckar "), authentication);

        ArgumentCaptor<StockLevel> saved = ArgumentCaptor.forClass(StockLevel.class);
        verify(stockLevelRepository).save(saved.capture());
        assertSame(testUser, saved.getValue().getUser());
        assertEquals(368, saved.getValue().getAmountKg());
        assertEquals("3 blöta säckar", saved.getValue().getNote());
    }

    @Test
    void set_onADateWithALevel_shouldReplaceIt() {
        StockLevel existing = level(1L, DATE, 400);
        existing.setNote("gammal");
        when(stockLevelRepository.findByDateAndUser(DATE, testUser)).thenReturn(Optional.of(existing));
        when(stockLevelRepository.save(any(StockLevel.class))).thenAnswer(invocation -> invocation.getArgument(0));

        controller.set(dto(DATE, 352, " "), authentication);

        verify(stockLevelRepository).save(existing);
        assertEquals(352, existing.getAmountKg());
        assertNull(existing.getNote());
    }

    @Test
    void update_ontoTheDateOfAnotherLevel_shouldThrowConflict() {
        when(stockLevelRepository.findByIdAndUser(1L, testUser)).thenReturn(Optional.of(level(1L, DATE, 400)));
        when(stockLevelRepository.findByDateAndUser(DATE.plusDays(1), testUser))
                .thenReturn(Optional.of(level(2L, DATE.plusDays(1), 300)));

        assertThrows(ConflictException.class,
                () -> controller.update(dto(DATE.plusDays(1), 350, null), 1L, authentication));
        verify(stockLevelRepository, never()).save(any(StockLevel.class));
    }

    @Test
    void update_ofAnotherUsersLevel_shouldThrowNotFound() {
        when(stockLevelRepository.findByIdAndUser(1L, testUser)).thenReturn(Optional.empty());

        assertThrows(ResourceNotFoundException.class,
                () -> controller.update(dto(DATE, 350, null), 1L, authentication));
        verify(stockLevelRepository, never()).save(any(StockLevel.class));
    }

    @Test
    void delete_shouldRemoveOwnLevel() {
        StockLevel existing = level(1L, DATE, 400);
        when(stockLevelRepository.findByIdAndUser(1L, testUser)).thenReturn(Optional.of(existing));

        controller.delete(1L, authentication);

        verify(stockLevelRepository).delete(existing);
    }
}
