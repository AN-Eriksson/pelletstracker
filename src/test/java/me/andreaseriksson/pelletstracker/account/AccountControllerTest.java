package me.andreaseriksson.pelletstracker.account;

import me.andreaseriksson.pelletstracker.user.AppUser;
import me.andreaseriksson.pelletstracker.user.AppUserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.core.Authentication;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AccountControllerTest {

    @Mock
    private AppUserRepository appUserRepository;

    @Mock
    private AccountService accountService;

    @Mock
    private Authentication authentication;

    @InjectMocks
    private AccountController controller;

    private AppUser testUser;
    private MockHttpServletRequest request;
    private MockHttpSession session;

    @BeforeEach
    void setUp() {
        testUser = new AppUser();
        testUser.setUsername("testuser");
        when(authentication.getName()).thenReturn("testuser");
        request = new MockHttpServletRequest();
        session = new MockHttpSession();
        request.setSession(session);
    }

    @Test
    void delete_withOwnUsername_shouldDeleteTheAccountAndEndTheSession() {
        when(appUserRepository.findByUsername("testuser")).thenReturn(Optional.of(testUser));

        var response = controller.delete(new AccountController.DeleteRequest(" testuser "), authentication, request);

        assertEquals(204, response.getStatusCode().value());
        verify(accountService).delete(testUser);
        assertTrue(session.isInvalid());
    }

    @Test
    void delete_withAnotherName_shouldDeleteNothing() {
        var response = controller.delete(new AccountController.DeleteRequest("Testuser"), authentication, request);

        assertEquals(400, response.getStatusCode().value());
        verify(accountService, never()).delete(any());
        assertFalse(session.isInvalid());
    }

    @Test
    void delete_withoutAName_shouldDeleteNothing() {
        var response = controller.delete(new AccountController.DeleteRequest(null), authentication, request);

        assertEquals(400, response.getStatusCode().value());
        verify(accountService, never()).delete(any());
    }
}
