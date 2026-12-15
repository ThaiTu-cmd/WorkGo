package com.workgo.identity.service;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
class PasswordPolicyTest {
 @Test void bcryptLimitIsMeasuredInUtf8BytesAndMinimumInCharacters(){
  assertFalse(PasswordPolicy.valid(null));assertFalse(PasswordPolicy.valid("seven77"));assertTrue(PasswordPolicy.valid("eight888"));
  assertTrue(PasswordPolicy.valid("a".repeat(72)));assertFalse(PasswordPolicy.valid("a".repeat(73)));
  assertTrue(PasswordPolicy.valid("ệ".repeat(24)));assertFalse(PasswordPolicy.valid("ệ".repeat(25)));
  assertTrue(PasswordPolicy.valid("<password>"));
 }
}
