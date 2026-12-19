package me.andreaseriksson.pelletstracker.account;

import me.andreaseriksson.pelletstracker.user.AppUser;
import me.andreaseriksson.pelletstracker.user.AppUserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.session.FindByIndexNameSessionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Deletes a user and everything that belongs to them. The database removes consumption, deliveries,
 * stock levels and the GitHub link with the user (ON DELETE CASCADE, Flyway V8 and V6); the login
 * sessions have no foreign key, so they are found by the username stored with them and deleted here.
 */
@Service
public class AccountService {

    private static final Logger logger = LoggerFactory.getLogger(AccountService.class);

    private final AppUserRepository appUserRepository;
    // Absent in @WebMvcTest slices, which have no Spring Session
    private final ObjectProvider<FindByIndexNameSessionRepository<?>> sessionRepository;

    public AccountService(AppUserRepository appUserRepository,
                          ObjectProvider<FindByIndexNameSessionRepository<?>> sessionRepository) {
        this.appUserRepository = appUserRepository;
        this.sessionRepository = sessionRepository;
    }

    @Transactional
    public void delete(AppUser user) {
        appUserRepository.delete(user);
        FindByIndexNameSessionRepository<?> sessions = sessionRepository.getIfAvailable();
        if (sessions != null) {
            sessions.findByPrincipalName(user.getUsername()).keySet().forEach(sessions::deleteById);
        }
        // The id only: the username is the user's personal data and was just deleted
        logger.info("Deleted account {}", user.getId());
    }
}
