package com.workgo.identity.service;
import com.workgo.identity.Exception.*;
import java.nio.charset.StandardCharsets;
public final class PasswordPolicy {
 private PasswordPolicy(){}
 public static boolean valid(String value){return value!=null&&value.length()>=8&&value.getBytes(StandardCharsets.UTF_8).length<=72;}
 public static void validate(String value){if(!valid(value))throw new AppException(ErrorCode.PASSWORD_INVALID);}
}
