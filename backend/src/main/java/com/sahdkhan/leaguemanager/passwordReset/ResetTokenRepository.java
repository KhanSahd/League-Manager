package com.sahdkhan.leaguemanager.passwordReset;

import org.springframework.data.jpa.repository.JpaRepository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;

import java.util.Optional;
import java.util.UUID;

public interface ResetTokenRepository extends JpaRepository<ResetToken, UUID >
{
    void deleteByUserId( UUID userId );

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<ResetToken> findByToken( String token);
}
