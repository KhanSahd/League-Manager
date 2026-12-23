package com.sahdkhan.leaguemanager.passwordReset;

import com.sahdkhan.leaguemanager.responses.ApiResponse;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;


@RestController
@RequestMapping("/api/password-reset")
public class PasswordResetController
{
    private final PasswordResetService resetService;

    public PasswordResetController(PasswordResetService resetService) {
        this.resetService = resetService;
    }

    record ResetRequest(@NotBlank @Email String email) {}

    record ResetInfo( @NotBlank String token, @NotBlank String password ) {}

    @PostMapping("/forgot-password")
    public ResponseEntity<ApiResponse> requestReset( @Valid @RequestBody ResetRequest request)
    {
        resetService.processRequest(request.email());
        return ResponseEntity.ok(
                new ApiResponse("If the email is registered, you'll get a reset link")
        );
    }

    @PostMapping("/reset-password")
    public ResponseEntity<ApiResponse> submitPasswordReset( @Valid @RequestBody ResetInfo request )
    {
        resetService.resetPassword(request.token(), request.password());
        return ResponseEntity.ok(new ApiResponse("Password successfully updated"));
    }
}
