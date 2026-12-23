package com.sahdkhan.leaguemanager.league;

import org.springframework.data.jpa.repository.JpaRepository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface LeagueInviteRepository extends JpaRepository<LeagueInvite, UUID> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<LeagueInvite> findForUpdateByCode(String code);

    Optional<LeagueInvite> findByCode(String code);
    List<LeagueInvite> findByLeague(League league);
}
