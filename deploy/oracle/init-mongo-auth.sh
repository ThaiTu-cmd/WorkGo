#!/bin/sh
set -eu
# Replica set election is handled by the mongodb-communication healthcheck.
# Create or update the least-privilege application user, then apply replay-safe indexes.
mongosh "mongodb://mongodb-communication:27017/admin?replicaSet=rs0&directConnection=true" \
  --quiet \
  -u "$MONGO_ROOT_USER" \
  -p "$MONGO_ROOT_PASSWORD" \
  --authenticationDatabase admin \
  --eval '
    const dbName = process.env.COMMUNICATION_DB || "communication_db";
    const appUser = process.env.MONGO_APP_USER;
    const appPwd = process.env.MONGO_APP_PASSWORD;
    if (!appUser || !appPwd) { throw new Error("MONGO_APP_USER and MONGO_APP_PASSWORD are required"); }
    const targetDb = db.getSiblingDB(dbName);
    const existing = targetDb.getUser(appUser);
    if (existing) {
      targetDb.updateUser(appUser, { pwd: appPwd, roles: [{ role: "readWrite", db: dbName }] });
    } else {
      targetDb.createUser({ user: appUser, pwd: appPwd, roles: [{ role: "readWrite", db: dbName }] });
    }
  '

mongosh "mongodb://mongodb-communication:27017/${COMMUNICATION_DB:-communication_db}?replicaSet=rs0&directConnection=true" \
  --quiet \
  -u "$MONGO_ROOT_USER" \
  -p "$MONGO_ROOT_PASSWORD" \
  --authenticationDatabase admin \
  /workgo/mongo-indexes.js
