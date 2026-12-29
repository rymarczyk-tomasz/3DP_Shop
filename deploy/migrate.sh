#!/bin/sh
# In the tools container: brings the database to the version of this image. A failure leaves with an
# error, and deploy.sh then keeps the old version of the app.
set -eu
node_modules/.bin/prisma migrate deploy
node_modules/.bin/prisma db execute --file stack/deploy/db/grants.sql
