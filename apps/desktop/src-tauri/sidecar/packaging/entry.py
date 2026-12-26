"""Point d'entrée du moteur empaqueté par ``infra/scripts/build-sidecar.mjs``."""

import sys

from sidecar.rpc import main

sys.exit(main())
