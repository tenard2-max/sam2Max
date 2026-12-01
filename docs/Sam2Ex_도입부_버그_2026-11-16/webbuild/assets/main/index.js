System.register("chunks:///_virtual/AdvisorPreview.ts", ['cc', './SeededRng.ts', './DomesticSuccess.ts', './OfficerPower.ts', './EnvoyScore.ts', './Search.ts'], function (exports) {
  var cclegacy, SeededRng, advisorShownRate, advisorErrorMax, advisorAdvice, domesticSuccessRate, domesticStatTriple, officerPower, previewEnvoyRate, Search;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      SeededRng = module.SeededRng;
    }, function (module) {
      advisorShownRate = module.advisorShownRate;
      advisorErrorMax = module.advisorErrorMax;
      advisorAdvice = module.advisorAdvice;
      domesticSuccessRate = module.domesticSuccessRate;
    }, function (module) {
      domesticStatTriple = module.domesticStatTriple;
      officerPower = module.officerPower;
    }, function (module) {
      previewEnvoyRate = module.previewEnvoyRate;
    }, function (module) {
      Search = module.Search;
    }],
    execute: function () {
      exports({
        advisorPreviewSeed: advisorPreviewSeed,
        formatShownRateLine: formatShownRateLine,
        previewCommand: previewCommand
      });
      cclegacy._RF.push({}, "1eca6Mp+6hG/q5/NMhZxFTV", "AdvisorPreview", undefined);
      var ALWAYS_OK = ['무장보내기', '물자보내기'];
      var ENVOY_TYPES = ['등용', '설득', '내응'];
      var SEARCH_TYPES = ['탐색'];
      var ROLLED_DOMESTIC = ['농업개발', '상업개발', '방어강화', '치수', '선정', '훈련', '징병', '포상', '시장거래', '첩보'];

      /**
       * Stable preview seed: same turn/city/cmd/officer/target → same shownRate.
       */
      function advisorPreviewSeed(rngSeed, turn, cityCode, commandType, generalCode, target) {
        if (target === void 0) {
          target = '';
        }
        var h = (rngSeed ^ turn * 997 ^ generalCode * 17) >>> 0;
        var key = cityCode + "|" + commandType + "|" + target;
        for (var i = 0; i < key.length; i += 1) {
          h = Math.imul(h ^ key.charCodeAt(i), 16777619) >>> 0;
        }
        return h;
      }
      function previewCommand(state, balance, opts) {
        var _faction$advisorCode, _advisorCat$stats$int, _opts$generalCode, _opts$target;
        var alwaysSucceeds = ALWAYS_OK.includes(opts.type);
        var faction = state.getFaction(opts.factionId);
        var advisorCode = (_faction$advisorCode = faction == null ? void 0 : faction.advisorCode) != null ? _faction$advisorCode : null;
        var advisorCat = advisorCode != null ? state.generalCatalog.get(advisorCode) : undefined;
        var advisorIntel = (_advisorCat$stats$int = advisorCat == null ? void 0 : advisorCat.stats.intel) != null ? _advisorCat$stats$int : null;
        var trueRate = alwaysSucceeds ? 1 : null;
        if (!alwaysSucceeds) {
          trueRate = resolveTrueRate(state, balance, opts);
        }
        var summary = buildSummary(state, opts, trueRate, alwaysSucceeds);
        if (trueRate == null) {
          return {
            trueRate: null,
            shownRate: null,
            advice: null,
            exact: false,
            advisorIntel: advisorIntel,
            alwaysSucceeds: alwaysSucceeds,
            summary: summary
          };
        }
        if (advisorIntel == null) {
          return {
            trueRate: trueRate,
            shownRate: null,
            advice: null,
            exact: false,
            advisorIntel: null,
            alwaysSucceeds: alwaysSucceeds,
            summary: summary
          };
        }
        var seed = advisorPreviewSeed(state.rngSeed, state.turn, opts.cityCode, opts.type, (_opts$generalCode = opts.generalCode) != null ? _opts$generalCode : 0, (_opts$target = opts.target) != null ? _opts$target : '');
        var noise = new SeededRng(seed).next();
        var shown = advisorShownRate(trueRate, advisorIntel, noise, balance);
        var err = advisorErrorMax(advisorIntel, balance);
        return {
          trueRate: trueRate,
          shownRate: shown,
          advice: advisorAdvice(shown, balance),
          exact: err < 1e-9,
          advisorIntel: advisorIntel,
          alwaysSucceeds: alwaysSucceeds,
          summary: summary
        };
      }
      function resolveTrueRate(state, balance, opts) {
        var city = state.getCity(opts.cityCode);
        var officerCode = opts.generalCode;
        if (!city || officerCode === undefined) {
          return null;
        }
        var cat = state.generalCatalog.get(officerCode);
        var officer = state.getGeneral(officerCode);
        if (!cat || !officer) {
          return null;
        }
        if (SEARCH_TYPES.includes(opts.type)) {
          return Search.searchRate(cat.stats.intel, cat.stats.charm, city.morale, balance);
        }
        if (ENVOY_TYPES.includes(opts.type)) {
          var _target$loyalty;
          var targetCode = opts.target ? Number(opts.target) : NaN;
          var target = Number.isFinite(targetCode) ? state.getGeneral(targetCode) : null;
          var loyalty = (_target$loyalty = target == null ? void 0 : target.loyalty) != null ? _target$loyalty : balance.gameState.freePoolLoyalty;
          var isLord = [].concat(state.factions.values()).some(function (f) {
            return f.leaderCode === targetCode;
          });
          var kind = opts.type === '내응' ? 'poach' : opts.type === '설득' ? 'persuade' : 'recruit';
          return previewEnvoyRate(kind, cat.stats.charm, cat.stats.intel, cat.stats.politics, loyalty, balance, {
            isLord: isLord
          });
        }
        if (ROLLED_DOMESTIC.includes(opts.type)) {
          var triple = domesticStatTriple(opts.type, cat.stats);
          if (!triple) {
            return 1;
          }
          var power = officerPower(triple.s1, triple.s2, triple.s3, officer.loyalty, balance);
          return domesticSuccessRate(power, balance);
        }
        return 1;
      }
      function buildSummary(state, opts, trueRate, alwaysSucceeds) {
        var _state$generalCatalog, _state$generalCatalog2;
        var officerName = opts.generalCode != null ? (_state$generalCatalog = (_state$generalCatalog2 = state.generalCatalog.get(opts.generalCode)) == null ? void 0 : _state$generalCatalog2.name) != null ? _state$generalCatalog : String(opts.generalCode) : '(자동)';
        var rateText = alwaysSucceeds ? '100%' : trueRate == null ? '?' : Math.round(trueRate * 100) + "%";
        return opts.type + " / \uC218\uD589: " + officerName + " / \uAE30\uC900\uC131\uACF5\uB960 " + rateText;
      }
      function formatShownRateLine(preview) {
        if (preview.alwaysSucceeds) {
          return '예상 성공률: 100% (자동 성공)';
        }
        if (preview.shownRate == null) {
          return '예상 성공률: ? (모사 없음)';
        }
        var pct = Math.round(preview.shownRate * 100);
        if (preview.exact) {
          return "\uC608\uC0C1 \uC131\uACF5\uB960: \uC815\uD655 " + pct + "%";
        }
        return "\uC608\uC0C1 \uC131\uACF5\uB960: " + pct + "%";
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/Affinity.ts", ['cc'], function (exports) {
  var cclegacy;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
    }],
    execute: function () {
      exports({
        affinity01: affinity01,
        originHash00to99: originHash00to99,
        resolveOriginLabel: resolveOriginLabel
      });
      cclegacy._RF.push({}, "26179yQ/UNHtbYyFTWw2ISt", "Affinity", undefined);
      /**
       * Origin affinity 0–100 from stable hash of origin strings (no DB 상성 field).
       * Same origin → 100.
       */
      function originHash00to99(origin) {
        var s = origin || '';
        var h = 2166136261;
        for (var i = 0; i < s.length; i += 1) {
          h ^= s.charCodeAt(i);
          h = Math.imul(h, 16777619);
        }
        return Math.abs(h) % 100;
      }
      function affinity01(originA, originB) {
        if (originA === originB && originA.length > 0) {
          return 100;
        }
        return 100 - Math.abs(originHash00to99(originA) - originHash00to99(originB));
      }

      /** Resolve display origin: 국적 → 출처 → 대륙 style fields already normalized to `origin`. */
      function resolveOriginLabel(general, unknown) {
        if (unknown === void 0) {
          unknown = '미분류';
        }
        return general.origin || general.nationality || general.source || general.continent || unknown;
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/AIController.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './JsonRepository.ts'], function (exports) {
  var _createForOfIteratorHelperLoose, _asyncToGenerator, _regeneratorRuntime, cclegacy, loadJson;
  return {
    setters: [function (module) {
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
      _asyncToGenerator = module.asyncToGenerator;
      _regeneratorRuntime = module.regeneratorRuntime;
    }, function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      loadJson = module.loadJson;
    }],
    execute: function () {
      cclegacy._RF.push({}, "0121fyO8RJLyrb5D2N2msi8", "AIController", undefined);
      function cityNumber(code) {
        var match = code.match(/-(\d+)$/);
        return match ? Number(match[1]) : 0;
      }
      function sameWorldPrefix(a, b) {
        return a.split('-')[0] === b.split('-')[0];
      }

      /**
       * Basic computer faction planner.
       * Thresholds and adjacency heuristic come from ai_config.json.
       */
      var AIController = exports('AIController', /*#__PURE__*/function () {
        function AIController() {
          this.config = null;
        }
        var _proto = AIController.prototype;
        _proto.ensureConfig = /*#__PURE__*/function () {
          var _ensureConfig = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee() {
            return _regeneratorRuntime().wrap(function _callee$(_context) {
              while (1) switch (_context.prev = _context.next) {
                case 0:
                  if (this.config) {
                    _context.next = 4;
                    break;
                  }
                  _context.next = 3;
                  return loadJson('ai_config.json');
                case 3:
                  this.config = _context.sent;
                case 4:
                  return _context.abrupt("return", this.config);
                case 5:
                case "end":
                  return _context.stop();
              }
            }, _callee, this);
          }));
          function ensureConfig() {
            return _ensureConfig.apply(this, arguments);
          }
          return ensureConfig;
        }();
        _proto.setConfig = function setConfig(config) {
          this.config = config;
        }

        /** Build plans for every faction except the player. */;
        _proto.planAll = function planAll(state, playerFactionId) {
          var plans = {};
          for (var _iterator = _createForOfIteratorHelperLoose(state.factions.keys()), _step; !(_step = _iterator()).done;) {
            var factionId = _step.value;
            if (factionId === playerFactionId) {
              continue;
            }
            plans[factionId] = this.planFaction(state, factionId);
          }
          return plans;
        };
        _proto.planFaction = function planFaction(state, factionId) {
          var config = this.requireConfig();
          var commands = [];
          var faction = state.getFaction(factionId);
          if (!faction) {
            return commands;
          }

          // Domestic per owned city
          var domesticCount = 0;
          for (var _iterator2 = _createForOfIteratorHelperLoose(faction.cities), _step2; !(_step2 = _iterator2()).done;) {
            var cityCode = _step2.value;
            if (domesticCount >= config.maxDomesticCommandsPerTurn) {
              break;
            }
            var city = state.getCity(cityCode);
            if (!city || city.factionId !== factionId) {
              continue;
            }
            var officer = this.pickOfficer(state, cityCode, factionId);
            if (officer === null) {
              continue;
            }
            var type = this.pickDomesticType(city.defense, city.food, config);
            commands.push({
              type: type,
              factionId: factionId,
              generalCode: officer,
              cityCode: cityCode
            });
            domesticCount += 1;
          }

          // Attack: best adjacent target by troops/defense
          var attackCount = 0;
          for (var _iterator3 = _createForOfIteratorHelperLoose(faction.cities), _step3; !(_step3 = _iterator3()).done;) {
            var _cityCode = _step3.value;
            if (attackCount >= config.maxAttackCommandsPerTurn) {
              break;
            }
            var _city = state.getCity(_cityCode);
            if (!_city || _city.troops <= 0) {
              continue;
            }
            var _officer = this.pickOfficer(state, _cityCode, factionId);
            if (_officer === null) {
              continue;
            }
            var target = this.pickAttackTarget(state, _cityCode, factionId, _city.troops, config);
            if (!target) {
              continue;
            }
            commands.push({
              type: '출진',
              factionId: factionId,
              generalCode: _officer,
              cityCode: _cityCode,
              target: target
            });
            attackCount += 1;
          }
          return commands;
        };
        _proto.isAdjacent = function isAdjacent(a, b, distance) {
          if (!sameWorldPrefix(a, b) || a === b) {
            return false;
          }
          return Math.abs(cityNumber(a) - cityNumber(b)) <= distance;
        };
        _proto.pickDomesticType = function pickDomesticType(defense, food, config) {
          if (defense < config.defenseLowThreshold) {
            return '방어강화';
          }
          if (food < config.foodLowThreshold) {
            return '농업개발';
          }
          return '상업개발';
        };
        _proto.pickOfficer = function pickOfficer(state, cityCode, factionId) {
          var city = state.getCity(cityCode);
          if (!city) {
            return null;
          }
          for (var _iterator4 = _createForOfIteratorHelperLoose(city.garrison), _step4; !(_step4 = _iterator4()).done;) {
            var code = _step4.value;
            var g = state.getGeneral(code);
            if (g && g.factionId === factionId && g.status === '대기') {
              return code;
            }
          }
          return null;
        };
        _proto.pickAttackTarget = function pickAttackTarget(state, fromCode, factionId, troops, config) {
          var best = null;
          var bestScore = -Infinity;
          for (var _iterator5 = _createForOfIteratorHelperLoose(state.cities.values()), _step5; !(_step5 = _iterator5()).done;) {
            var city = _step5.value;
            if (city.factionId === factionId) {
              continue;
            }
            if (!this.isAdjacent(fromCode, city.code, config.adjacencyCodeDistance)) {
              continue;
            }
            var score = troops / Math.max(1, city.defense);
            if (score < config.attackTroopAdvantageMin) {
              continue;
            }
            if (score > bestScore) {
              bestScore = score;
              best = city.code;
            }
          }
          return best;
        };
        _proto.requireConfig = function requireConfig() {
          if (!this.config) {
            throw new Error('AIConfig not loaded');
          }
          return this.config;
        };
        return AIController;
      }());
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/AssetsManifest.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './JsonRepository.ts'], function (exports) {
  var _asyncToGenerator, _regeneratorRuntime, cclegacy, loadJson;
  return {
    setters: [function (module) {
      _asyncToGenerator = module.asyncToGenerator;
      _regeneratorRuntime = module.regeneratorRuntime;
    }, function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      loadJson = module.loadJson;
    }],
    execute: function () {
      exports({
        findAudio: findAudio,
        findImage: findImage,
        loadAssetsManifest: loadAssetsManifest,
        resetAssetsManifestCache: resetAssetsManifestCache,
        resolveAssetPath: resolveAssetPath
      });
      cclegacy._RF.push({}, "332b1ppUjRKrbJt/rbGJMcb", "AssetsManifest", undefined);
      var cached = null;
      function loadAssetsManifest() {
        return _loadAssetsManifest.apply(this, arguments);
      }
      function _loadAssetsManifest() {
        _loadAssetsManifest = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee() {
          return _regeneratorRuntime().wrap(function _callee$(_context) {
            while (1) switch (_context.prev = _context.next) {
              case 0:
                if (!cached) {
                  _context.next = 2;
                  break;
                }
                return _context.abrupt("return", cached);
              case 2:
                _context.next = 4;
                return loadJson('assets_manifest.json');
              case 4:
                cached = _context.sent;
                return _context.abrupt("return", cached);
              case 6:
              case "end":
                return _context.stop();
            }
          }, _callee);
        }));
        return _loadAssetsManifest.apply(this, arguments);
      }
      function resetAssetsManifestCache() {
        cached = null;
      }
      function findImage(manifest, id) {
        var _manifest$images$find;
        return (_manifest$images$find = manifest.images.find(function (item) {
          return item.id === id;
        })) != null ? _manifest$images$find : null;
      }
      function findAudio(manifest, id) {
        var _manifest$audio$find;
        return (_manifest$audio$find = manifest.audio.find(function (item) {
          return item.id === id;
        })) != null ? _manifest$audio$find : null;
      }

      /** Resolve absolute resource path from manifest entry. */
      function resolveAssetPath(manifest, relativePath) {
        var base = manifest.basePath.endsWith('/') ? manifest.basePath : manifest.basePath + "/";
        return "" + base + relativePath;
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/AutoBattle.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './SeededRng.ts', './BattleBoard.ts', './HexGrid.ts', './WallRule.ts'], function (exports) {
  var _createForOfIteratorHelperLoose, cclegacy, SeededRng, BattleBoard, hexDistance, WallRule;
  return {
    setters: [function (module) {
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
    }, function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      SeededRng = module.SeededRng;
    }, function (module) {
      BattleBoard = module.BattleBoard;
    }, function (module) {
      hexDistance = module.hexDistance;
    }, function (module) {
      WallRule = module.WallRule;
    }],
    execute: function () {
      cclegacy._RF.push({}, "3ef9ffrpwNMe6iUYj4dXJG/", "AutoBattle", undefined);
      /**
       * Deterministic auto-battle on a hex board (same seed → same result).
       */
      var AutoBattle = exports('AutoBattle', /*#__PURE__*/function () {
        function AutoBattle() {}
        AutoBattle.run = function run(setup, balance, unitTypes, generals, seed) {
          var typeMap = new Map(unitTypes.map(function (t) {
            return [t.id, t];
          }));
          var wall = {
            enabled: setup.hasWall,
            hp: setup.hasWall ? setup.cityDefense : 0,
            insideMinCol: balance.battle.wallInsideMinCol,
            gateCol: balance.battle.gateCol,
            wallBonus: balance.battle.wallBonus
          };
          var board = new BattleBoard(balance, typeMap, generals, wall);
          var rng = new SeededRng(seed);
          var row = 0;
          for (var _iterator = _createForOfIteratorHelperLoose(setup.attackers), _step; !(_step = _iterator()).done;) {
            var a = _step.value;
            var _unit = {
              id: "A" + a.generalCode,
              side: 'attacker',
              generalCode: a.generalCode,
              unitTypeId: a.unitTypeId,
              troops: a.troops,
              pos: {
                q: balance.battle.attackerStartCol,
                r: row % balance.battle.boardHeight
              },
              element: a.element,
              moved: false,
              alive: true
            };
            board.place(_unit);
            row += 1;
          }
          row = 0;
          for (var _iterator2 = _createForOfIteratorHelperLoose(setup.defenders), _step2; !(_step2 = _iterator2()).done;) {
            var d = _step2.value;
            var _unit2 = {
              id: "D" + d.generalCode,
              side: 'defender',
              generalCode: d.generalCode,
              unitTypeId: d.unitTypeId,
              troops: d.troops,
              pos: {
                q: Math.min(balance.battle.defenderStartCol, balance.battle.boardWidth - 1),
                r: row % balance.battle.boardHeight
              },
              element: d.element,
              moved: false,
              alive: true
            };
            board.place(_unit2);
            row += 1;
          }

          // Tactic phase: highest intel attacker may damage one defender
          this.applyTactic(board, balance, generals, rng);
          var attacks = [];
          var maxTurns = balance.battle.maxBattleTurns;
          for (var t = 1; t <= maxTurns; t += 1) {
            board.turn = t;
            if (board.living('attacker').length === 0 || board.living('defender').length === 0) {
              break;
            }

            // Siege chip each turn while wall stands
            if (wall.enabled && wall.hp > 0) {
              var siege = board.living('attacker').reduce(function (sum, u) {
                var _g$stats$science;
                var g = generals.get(u.generalCode);
                return sum + ((_g$stats$science = g == null ? void 0 : g.stats.science) != null ? _g$stats$science : 0);
              }, 0);
              WallRule.applySiegeDamage(wall, Math.floor(siege * 0.01));
            }
            for (var _iterator3 = _createForOfIteratorHelperLoose(['attacker', 'defender']), _step3; !(_step3 = _iterator3()).done;) {
              var side = _step3.value;
              for (var _iterator4 = _createForOfIteratorHelperLoose(board.living(side)), _step4; !(_step4 = _iterator4()).done;) {
                var unit = _step4.value;
                var type = typeMap.get(unit.unitTypeId);
                board.tryMove(unit, type.move);
                var enemies = board.living(side === 'attacker' ? 'defender' : 'attacker');
                var target = enemies[0];
                var best = Infinity;
                for (var _iterator5 = _createForOfIteratorHelperLoose(enemies), _step5; !(_step5 = _iterator5()).done;) {
                  var e = _step5.value;
                  var score = hexDistance(unit.pos, e.pos);
                  if (score < best) {
                    best = score;
                    target = e;
                  }
                }
                if (target) {
                  var result = board.tryAttack(unit, target, rng);
                  if (result) {
                    attacks.push(result);
                  }
                }
              }
            }
          }
          var atkLeft = board.living('attacker');
          var defLeft = board.living('defender');
          var outcome = 'draw';
          if (atkLeft.length > 0 && defLeft.length === 0) {
            outcome = 'attacker_win';
          } else if (defLeft.length > 0 && atkLeft.length === 0) {
            outcome = 'defender_win';
          } else if (wall.hp <= 0 && defLeft.length === 0) {
            outcome = 'attacker_win';
          }
          return {
            outcome: outcome,
            turns: board.turn,
            boardSnapshot: board.snapshotKey(),
            attacks: attacks,
            remainingAttackerTroops: atkLeft.reduce(function (s, u) {
              return s + u.troops;
            }, 0),
            remainingDefenderTroops: defLeft.reduce(function (s, u) {
              return s + u.troops;
            }, 0),
            remainingWallHp: wall.enabled ? Math.max(0, wall.hp) : 0
          };
        };
        AutoBattle.applyTactic = function applyTactic(board, balance, generals, rng) {
          var _generals$get$stats$i, _generals$get;
          var attackers = board.living('attacker');
          if (attackers.length === 0) {
            return;
          }
          var best = attackers[0];
          var bestIntel = (_generals$get$stats$i = (_generals$get = generals.get(best.generalCode)) == null ? void 0 : _generals$get.stats.intel) != null ? _generals$get$stats$i : 0;
          for (var _iterator6 = _createForOfIteratorHelperLoose(attackers), _step6; !(_step6 = _iterator6()).done;) {
            var _generals$get$stats$i2, _generals$get2;
            var u = _step6.value;
            var intel = (_generals$get$stats$i2 = (_generals$get2 = generals.get(u.generalCode)) == null ? void 0 : _generals$get2.stats.intel) != null ? _generals$get$stats$i2 : 0;
            if (intel > bestIntel) {
              bestIntel = intel;
              best = u;
            }
          }
          var rate = bestIntel / 999 * balance.battle.tacticWeight;
          if (rng.next() >= rate) {
            return;
          }
          var defenders = board.living('defender');
          if (defenders.length === 0) {
            return;
          }
          var target = defenders[Math.floor(rng.next() * defenders.length)];
          var dmg = Math.floor(target.troops * balance.battle.tacticTroopDamageRate);
          target.troops = Math.max(0, target.troops - dmg);
          if (target.troops <= 0) {
            target.alive = false;
          }
        };
        return AutoBattle;
      }());
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/BalanceConfig.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './JsonRepository.ts'], function (exports) {
  var _asyncToGenerator, _regeneratorRuntime, cclegacy, loadJson;
  return {
    setters: [function (module) {
      _asyncToGenerator = module.asyncToGenerator;
      _regeneratorRuntime = module.regeneratorRuntime;
    }, function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      loadJson = module.loadJson;
    }],
    execute: function () {
      exports({
        getBalanceCached: getBalanceCached,
        loadBalance: loadBalance,
        resetBalanceCache: resetBalanceCache
      });
      cclegacy._RF.push({}, "212868m3q1JUIWzWO7HBi5M", "BalanceConfig", undefined);
      var cached = null;
      function loadBalance() {
        return _loadBalance.apply(this, arguments);
      }
      function _loadBalance() {
        _loadBalance = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee() {
          return _regeneratorRuntime().wrap(function _callee$(_context) {
            while (1) switch (_context.prev = _context.next) {
              case 0:
                if (!cached) {
                  _context.next = 2;
                  break;
                }
                return _context.abrupt("return", cached);
              case 2:
                _context.next = 4;
                return loadJson('balance.json');
              case 4:
                cached = _context.sent;
                return _context.abrupt("return", cached);
              case 6:
              case "end":
                return _context.stop();
            }
          }, _callee);
        }));
        return _loadBalance.apply(this, arguments);
      }
      function getBalanceCached() {
        return cached;
      }

      /** Test helper. */
      function resetBalanceCache() {
        cached = null;
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/BattleBoard.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './HexGrid.ts', './WallRule.ts'], function (exports) {
  var _createForOfIteratorHelperLoose, cclegacy, hexInBounds, hexEqual, hexDistance, hexStepToward, hexKey, WallRule;
  return {
    setters: [function (module) {
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
    }, function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      hexInBounds = module.hexInBounds;
      hexEqual = module.hexEqual;
      hexDistance = module.hexDistance;
      hexStepToward = module.hexStepToward;
      hexKey = module.hexKey;
    }, function (module) {
      WallRule = module.WallRule;
    }],
    execute: function () {
      cclegacy._RF.push({}, "4160fLbx6tCTbvtpY/2kUtu", "BattleBoard", undefined);
      function readStat(general, key) {
        var _stats$key;
        var stats = general.stats;
        return (_stats$key = stats[key]) != null ? _stats$key : 0;
      }
      var BattleBoard = exports('BattleBoard', /*#__PURE__*/function () {
        function BattleBoard(balance, unitTypes, generals, wall) {
          this.width = void 0;
          this.height = void 0;
          this.units = [];
          this.wall = void 0;
          this.turn = 0;
          this.balance = balance;
          this.unitTypes = unitTypes;
          this.generals = generals;
          this.width = balance.battle.boardWidth;
          this.height = balance.battle.boardHeight;
          this.wall = wall;
        }
        var _proto = BattleBoard.prototype;
        _proto.place = function place(unit) {
          if (!hexInBounds(unit.pos, this.width, this.height)) {
            return false;
          }
          if (this.unitAt(unit.pos)) {
            return false;
          }
          var type = this.unitTypes.get(unit.unitTypeId);
          if (!type) {
            return false;
          }
          unit.troops = Math.min(unit.troops, this.balance.battle.troopMax);
          this.units.push(unit);
          return true;
        };
        _proto.unitAt = function unitAt(pos) {
          var _this$units$find;
          return (_this$units$find = this.units.find(function (u) {
            return u.alive && hexEqual(u.pos, pos);
          })) != null ? _this$units$find : null;
        };
        _proto.living = function living(side) {
          return this.units.filter(function (u) {
            return u.alive && (side ? u.side === side : true);
          });
        };
        _proto.combatPower = function combatPower(unit) {
          var type = this.unitTypes.get(unit.unitTypeId);
          var general = this.generals.get(unit.generalCode);
          var primary = readStat(general, type.primaryStat);
          if (type.secondaryStat) {
            primary = (primary + readStat(general, type.secondaryStat)) / 2;
          }
          var power = primary * unit.troops * type.unitCoef;
          power *= WallRule.combatMultiplier(unit.pos, this.wall);
          return power;
        };
        _proto.defenseValue = function defenseValue(unit) {
          var type = this.unitTypes.get(unit.unitTypeId);
          var general = this.generals.get(unit.generalCode);
          var def = type.baseDefense + general.stats.stamina * this.balance.battle.defenseFactor;
          def *= WallRule.combatMultiplier(unit.pos, this.wall);
          return def;
        };
        _proto.counterModifier = function counterModifier(attackerTypeId, defenderTypeId) {
          var atk = this.unitTypes.get(attackerTypeId);
          if (!atk) {
            return 0;
          }
          if (atk.strongAgainst.includes(defenderTypeId)) {
            return this.balance.battle.counterBonus;
          }
          if (atk.weakAgainst.includes(defenderTypeId)) {
            return this.balance.battle.counterPenalty;
          }
          return 0;
        };
        _proto.elementModifier = function elementModifier(attacker, defender) {
          var atkType = this.unitTypes.get(attacker.unitTypeId);
          var defType = this.unitTypes.get(defender.unitTypeId);
          if (!(atkType != null && atkType.usesElement) || !(defType != null && defType.usesElement)) {
            return 0;
          }
          if (!attacker.element || !defender.element) {
            return 0;
          }
          var cycle = this.balance.battle.elementCycle;
          var ai = cycle.indexOf(attacker.element);
          var di = cycle.indexOf(defender.element);
          if (ai < 0 || di < 0) {
            return 0;
          }
          // 화>풍>지>수>화 : attacker beats next in cycle? Spec: 화 > 풍 > 지 > 수 > 화
          // So index i beats (i+1)%4
          if ((ai + 1) % cycle.length === di) {
            return this.balance.battle.counterBonus;
          }
          if ((di + 1) % cycle.length === ai) {
            return this.balance.battle.counterPenalty;
          }
          return 0;
        };
        _proto.computeDamage = function computeDamage(attacker, defender, rng) {
          var power = this.combatPower(attacker);
          var defense = this.defenseValue(defender);
          var raw = power - defense;
          if (raw < 0) {
            raw = 0;
          }
          var counter = this.counterModifier(attacker.unitTypeId, defender.unitTypeId);
          var element = this.elementModifier(attacker, defender);
          raw *= 1 + counter + element;
          var _this$balance$battle = this.balance.battle,
            randomMin = _this$balance$battle.randomMin,
            randomMax = _this$balance$battle.randomMax;
          var roll = randomMin + rng.next() * (randomMax - randomMin);
          return Math.floor(raw * roll);
        };
        _proto.tryAttack = function tryAttack(attacker, defender, rng) {
          if (!attacker.alive || !defender.alive) {
            return null;
          }
          var type = this.unitTypes.get(attacker.unitTypeId);
          var dist = hexDistance(attacker.pos, defender.pos);
          if (dist < type.rangeMin || dist > type.rangeMax) {
            return null;
          }
          var damage = this.computeDamage(attacker, defender, rng);
          defender.troops = Math.max(0, defender.troops - damage);
          var killed = defender.troops <= 0;
          if (killed) {
            defender.alive = false;
          }
          return {
            attackerId: attacker.id,
            defenderId: defender.id,
            damage: damage,
            killed: killed
          };
        };
        _proto.tryMove = function tryMove(unit, steps) {
          if (!unit.alive || steps <= 0) {
            return;
          }
          var enemies = this.living(unit.side === 'attacker' ? 'defender' : 'attacker');
          if (enemies.length === 0) {
            return;
          }
          var nearest = enemies[0];
          var best = hexDistance(unit.pos, nearest.pos);
          for (var _iterator = _createForOfIteratorHelperLoose(enemies), _step; !(_step = _iterator()).done;) {
            var e = _step.value;
            var d = hexDistance(unit.pos, e.pos);
            if (d < best) {
              best = d;
              nearest = e;
            }
          }
          var type = this.unitTypes.get(unit.unitTypeId);
          var remaining = Math.min(steps, type.move);
          while (remaining > 0) {
            var next = hexStepToward(unit.pos, nearest.pos);
            if (hexEqual(next, unit.pos)) {
              break;
            }
            if (!hexInBounds(next, this.width, this.height)) {
              break;
            }
            // Gate lock: attackers cannot enter inside until wall hp 0
            if (unit.side === 'attacker' && this.wall.enabled && this.wall.hp > 0 && next.q >= this.wall.insideMinCol) {
              break;
            }
            if (this.unitAt(next)) {
              break;
            }
            unit.pos = next;
            remaining -= 1;
            if (hexDistance(unit.pos, nearest.pos) <= type.rangeMax) {
              break;
            }
          }
        };
        _proto.snapshotKey = function snapshotKey() {
          return this.units.map(function (u) {
            return u.id + ":" + u.side + ":" + u.alive + ":" + u.troops + ":" + hexKey(u.pos) + ":" + u.unitTypeId;
          }).sort().join('|');
        };
        return BattleBoard;
      }());
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/Captive.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './Affinity.ts', './EnvoyScore.ts'], function (exports) {
  var _createForOfIteratorHelperLoose, cclegacy, resolveOriginLabel, envoyScore, persuadeRate;
  return {
    setters: [function (module) {
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
    }, function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      resolveOriginLabel = module.resolveOriginLabel;
    }, function (module) {
      envoyScore = module.envoyScore;
      persuadeRate = module.persuadeRate;
    }],
    execute: function () {
      cclegacy._RF.push({}, "2f1eccL7QlFQ4wQ3YeATwtU", "Captive", undefined);
      function clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
      }

      /**
       * War captive flow: capture roll, persuade / release / execute / imprison, escape.
       */
      var Captive = exports('Captive', /*#__PURE__*/function () {
        function Captive() {}
        Captive.captureChance = function captureChance(atkForce, defForce, injured, balance) {
          var c = balance.captive;
          return clamp(c.captureBase + (atkForce - defForce) / c.captureForceDiv * c.captureForceWeight + (injured ? c.captureInjuredBonus : 0), c.captureMin, c.captureMax);
        }

        /** After attacker victory: try capture instead of free-pool dump. */;
        Captive.tryCaptureDefenders = function tryCaptureDefenders(state, defenderCodes, capturerFactionId, prisonCityCode, atkForce, rng, balance) {
          var captured = [];
          var releasedToFree = [];
          for (var _iterator = _createForOfIteratorHelperLoose(defenderCodes), _step; !(_step = _iterator()).done;) {
            var code = _step.value;
            var g = state.getGeneral(code);
            var cat = state.generalCatalog.get(code);
            if (!g || !cat) {
              continue;
            }
            var injured = g.status === '부상';
            var chance = this.captureChance(atkForce, cat.stats.force, injured, balance);
            if (rng.next() < chance) {
              g.status = '포로';
              g.factionId = null;
              g.cityCode = null;
              g.capturedByFactionId = capturerFactionId;
              g.prisonCityCode = prisonCityCode;
              captured.push(code);
            } else {
              g.status = '재야';
              g.factionId = null;
              g.cityCode = null;
              g.capturedByFactionId = null;
              g.prisonCityCode = null;
              releasedToFree.push(code);
            }
          }
          return {
            captured: captured,
            releasedToFree: releasedToFree
          };
        };
        Captive.apply = function apply(state, cmd, balance, rng) {
          if (!cmd.target) {
            return {
              command: cmd,
              ok: false,
              message: 'captive command needs target'
            };
          }
          var targetCode = Number(cmd.target);
          var target = state.getGeneral(targetCode);
          if (!target) {
            return {
              command: cmd,
              ok: false,
              message: 'unknown captive'
            };
          }
          switch (cmd.type) {
            case '설득':
              return this.persuade(state, cmd, targetCode, balance, rng);
            case '석방':
              return this.release(state, cmd, targetCode, balance);
            case '처형':
              return this.execute(state, cmd, targetCode, balance);
            case '투옥':
              return this.imprison(state, cmd, targetCode);
            default:
              return {
                command: cmd,
                ok: false,
                message: 'not a captive command'
              };
          }
        };
        Captive.persuade = function persuade(state, cmd, targetCode, balance, rng) {
          var target = state.getGeneral(targetCode);
          if (target.status !== '포로' && target.status !== '투옥') {
            return {
              command: cmd,
              ok: false,
              message: 'target not captive'
            };
          }
          if (target.capturedByFactionId !== cmd.factionId) {
            return {
              command: cmd,
              ok: false,
              message: 'not your captive'
            };
          }
          var faction = state.getFaction(cmd.factionId);
          if (faction && faction.leaderCode === targetCode) {
            return {
              command: cmd,
              ok: false,
              message: 'cannot persuade enemy lord'
            };
          }
          // Check if target is some other faction's lord
          for (var _iterator2 = _createForOfIteratorHelperLoose(state.factions.values()), _step2; !(_step2 = _iterator2()).done;) {
            var f = _step2.value;
            if (f.leaderCode === targetCode) {
              return {
                command: cmd,
                ok: false,
                message: 'cannot persuade a lord'
              };
            }
          }
          if (cmd.generalCode === undefined || !cmd.cityCode) {
            return {
              command: cmd,
              ok: false,
              message: '설득 needs generalCode and cityCode'
            };
          }
          var envoy = state.generalCatalog.get(cmd.generalCode);
          if (!envoy) {
            return {
              command: cmd,
              ok: false,
              message: 'envoy missing'
            };
          }
          var city = state.getCity(cmd.cityCode);
          if (!city || city.factionId !== cmd.factionId) {
            return {
              command: cmd,
              ok: false,
              message: 'invalid city'
            };
          }
          var score = envoyScore(envoy.stats.charm, envoy.stats.intel, envoy.stats.politics, balance);
          var rate = persuadeRate(score, target.loyalty, false, balance);
          if (rng.next() >= rate) {
            return {
              command: cmd,
              ok: false,
              message: "\uC124\uB4DD failed target=" + targetCode + " rate=" + rate.toFixed(3)
            };
          }
          target.factionId = cmd.factionId;
          target.cityCode = city.code;
          target.status = '대기';
          target.loyalty = balance.gameState.initialLoyalty;
          target.capturedByFactionId = null;
          target.prisonCityCode = null;
          if (!city.garrison.includes(targetCode)) {
            city.garrison.push(targetCode);
          }
          return {
            command: cmd,
            ok: true,
            message: "\uC124\uB4DD success target=" + targetCode
          };
        };
        Captive.release = function release(state, cmd, targetCode, _balance) {
          var target = state.getGeneral(targetCode);
          if (target.capturedByFactionId !== cmd.factionId) {
            return {
              command: cmd,
              ok: false,
              message: 'not your captive'
            };
          }
          for (var _iterator3 = _createForOfIteratorHelperLoose(state.factions.values()), _step3; !(_step3 = _iterator3()).done;) {
            var f = _step3.value;
            if (f.leaderCode === targetCode) {
              f.id;
              break;
            }
          }
          target.status = '재야';
          target.factionId = null;
          target.cityCode = null;
          target.capturedByFactionId = null;
          target.prisonCityCode = null;
          return {
            command: cmd,
            ok: true,
            message: "\uC11D\uBC29 target=" + targetCode
          };
        };
        Captive.execute = function execute(state, cmd, targetCode, balance) {
          var target = state.getGeneral(targetCode);
          if (target.capturedByFactionId !== cmd.factionId) {
            return {
              command: cmd,
              ok: false,
              message: 'not your captive'
            };
          }
          var faction = state.getFaction(cmd.factionId);
          if (faction) {
            var _balance$captive$exec, _balance$captive, _state$generalCatalog;
            faction.prestige = Math.max(0, faction.prestige - ((_balance$captive$exec = (_balance$captive = balance.captive) == null ? void 0 : _balance$captive.executePrestigePenalty) != null ? _balance$captive$exec : 10));
            var originT = resolveOriginLabel((_state$generalCatalog = state.generalCatalog.get(targetCode)) != null ? _state$generalCatalog : {});
            for (var _iterator4 = _createForOfIteratorHelperLoose(state.generals.values()), _step4; !(_step4 = _iterator4()).done;) {
              var _state$generalCatalog2;
              var g = _step4.value;
              if (g.factionId !== cmd.factionId) {
                continue;
              }
              var originG = resolveOriginLabel((_state$generalCatalog2 = state.generalCatalog.get(g.code)) != null ? _state$generalCatalog2 : {});
              if (originG === originT && originT) {
                var _balance$captive$exec2, _balance$captive2;
                g.loyalty = Math.max(0, g.loyalty - ((_balance$captive$exec2 = (_balance$captive2 = balance.captive) == null ? void 0 : _balance$captive2.executeSameOriginLoyaltyPenalty) != null ? _balance$captive$exec2 : 5));
              }
            }
          }
          // Remove from maps / prison
          if (target.prisonCityCode) {
            var city = state.getCity(target.prisonCityCode);
            if (city) {
              city.garrison = city.garrison.filter(function (c) {
                return c !== targetCode;
              });
            }
          }
          state.generals["delete"](targetCode);
          return {
            command: cmd,
            ok: true,
            message: "\uCC98\uD615 target=" + targetCode
          };
        };
        Captive.imprison = function imprison(state, cmd, targetCode) {
          var target = state.getGeneral(targetCode);
          if (target.capturedByFactionId !== cmd.factionId) {
            return {
              command: cmd,
              ok: false,
              message: 'not your captive'
            };
          }
          if (!cmd.cityCode) {
            return {
              command: cmd,
              ok: false,
              message: '투옥 needs cityCode'
            };
          }
          var city = state.getCity(cmd.cityCode);
          if (!city || city.factionId !== cmd.factionId) {
            return {
              command: cmd,
              ok: false,
              message: 'invalid prison city'
            };
          }
          target.status = '투옥';
          target.prisonCityCode = city.code;
          target.cityCode = null;
          return {
            command: cmd,
            ok: true,
            message: "\uD22C\uC625 target=" + targetCode + " at " + city.code
          };
        };
        Captive.escapeChance = function escapeChance(force, intel, defense, balance) {
          var c = balance.captive;
          return clamp(c.escapeBase + force / 999 * c.escapeForce + intel / 999 * c.escapeIntel - defense / 999 * c.escapeDefense, c.escapeMin, c.escapeMax);
        };
        return Captive;
      }());
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/CityLabelLayout.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './CityNamePlate.ts'], function (exports) {
  var _extends, _createForOfIteratorHelperLoose, cclegacy, cityNamePlateSize;
  return {
    setters: [function (module) {
      _extends = module.extends;
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
    }, function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      cityNamePlateSize = module.cityNamePlateSize;
    }],
    execute: function () {
      exports({
        boundsFromCityCenters: boundsFromCityCenters,
        countLabelPlacementOverlaps: countLabelPlacementOverlaps,
        labelPlacementsOverlapFree: labelPlacementsOverlapFree,
        labelPriorityForBorder: labelPriorityForBorder,
        resolveCityLabelPlacements: resolveCityLabelPlacements
      });
      cclegacy._RF.push({}, "9f909zqUhJBJKcpVv13g0D1", "CityLabelLayout", undefined);

      /** Optional soft bounds — plates prefer staying inside (right-edge bias). */

      function toBox(x, y, w, h, pad) {
        return {
          left: x - w / 2 - pad,
          right: x + w / 2 + pad,
          bottom: y - h / 2 - pad,
          top: y + h / 2 + pad
        };
      }
      function overlaps(a, b) {
        return !(a.right <= b.left || a.left >= b.right || a.top <= b.bottom || a.bottom >= b.top);
      }
      function fitsBounds(box, bounds) {
        if (!bounds) {
          return true;
        }
        return box.left >= bounds.minX && box.right <= bounds.maxX && box.bottom >= bounds.minY && box.top <= bounds.maxY;
      }
      function clampCenter(x, y, w, h, pad, bounds) {
        if (!bounds) {
          return {
            x: x,
            y: y
          };
        }
        var halfW = w / 2 + pad;
        var halfH = h / 2 + pad;
        return {
          x: Math.min(bounds.maxX - halfW, Math.max(bounds.minX + halfW, x)),
          y: Math.min(bounds.maxY - halfH, Math.max(bounds.minY + halfH, y))
        };
      }

      /**
       * Angle bias for cities near the right edge: prefer left / vertical first
       * so plates do not stack past the map's eastern silhouette.
       */
      function candidateAngles(ring, rightEdgeBias) {
        if (ring === 0) {
          return [0];
        }
        var count = Math.max(12, ring * 12);
        var raw = [];
        for (var i = 0; i < count; i += 1) {
          raw.push(i / count * Math.PI * 2);
        }
        if (rightEdgeBias <= 0.05) {
          return raw;
        }
        // Prefer π (left), then ±vertical, then others — scored by leftward component.
        return raw.sort(function (a, b) {
          var score = function score(ang) {
            return -Math.cos(ang) * (1 + rightEdgeBias * 2) + Math.abs(Math.sin(ang)) * 0.15;
          };
          return score(a) - score(b);
        });
      }
      function tryPlace(x, y, w, h, pad, boxes, bounds, enforceBounds) {
        var clamped = enforceBounds ? clampCenter(x, y, w, h, pad, bounds) : {
          x: x,
          y: y
        };
        var box = toBox(clamped.x, clamped.y, w, h, pad);
        if (enforceBounds && !fitsBounds(box, bounds)) {
          return null;
        }
        if (boxes.some(function (b) {
          return overlaps(box, b);
        })) {
          return null;
        }
        return clamped;
      }

      /**
       * Place city name plates without AABB overlap.
       * Priority cities keep closer to territory centers; others spiral outward.
       * Near the right bound, candidates prefer left/vertical offsets and soft clamp.
       * Tuned for WORLD_HEX_SIZE×2 (wider centers + larger search radius).
       */
      function resolveCityLabelPlacements(cities, fontSize, pad, bounds) {
        if (pad === void 0) {
          pad = 8;
        }
        if (bounds === void 0) {
          bounds = null;
        }
        var ordered = cities.map(function (c) {
          return _extends({}, c, cityNamePlateSize(c.name, fontSize));
        }).sort(function (a, b) {
          if (b.priority !== a.priority) {
            return b.priority - a.priority;
          }
          // Longer names first (harder).
          if (b.width !== a.width) {
            return b.width - a.width;
          }
          // Rightmost cities earlier so they claim inward slots first.
          if (a.center.x !== b.center.x) {
            return b.center.x - a.center.x;
          }
          return a.code.localeCompare(b.code);
        });
        var placed = [];
        var boxes = [];
        // Hex×2 world: larger step keeps plates clear even when centers cluster.
        var step = Math.max(28, Math.round(fontSize * 1.75 + 12));
        var spanX = bounds ? Math.max(1, bounds.maxX - bounds.minX) : 1;
        var maxRing = 96;
        for (var _iterator = _createForOfIteratorHelperLoose(ordered), _step; !(_step = _iterator()).done;) {
          var city = _step.value;
          var chosen = null;
          var rightEdgeBias = bounds ? Math.max(0, (city.center.x - bounds.minX) / spanX - 0.5) / 0.5 : 0;
          for (var ring = 0; ring <= maxRing && !chosen; ring += 1) {
            var angles = candidateAngles(ring, rightEdgeBias);
            for (var _iterator2 = _createForOfIteratorHelperLoose(angles), _step2; !(_step2 = _iterator2()).done;) {
              var angle = _step2.value;
              var dist = ring * step;
              var x = city.center.x + Math.cos(angle) * dist;
              var y = city.center.y + Math.sin(angle) * dist;
              if (rightEdgeBias > 0.15 && ring > 0) {
                x -= rightEdgeBias * step * 0.45;
              }
              chosen = tryPlace(x, y, city.width, city.height, pad, boxes, bounds, true);
              if (chosen) {
                boxes.push(toBox(chosen.x, chosen.y, city.width, city.height, pad));
                break;
              }
            }
          }
          if (!chosen) {
            // Column / row sweep with bounds.
            for (var k = 1; k <= 160 && !chosen; k += 1) {
              var tryPts = [{
                x: city.center.x - k * step,
                y: city.center.y
              }, {
                x: city.center.x - k * step,
                y: city.center.y + step
              }, {
                x: city.center.x - k * step,
                y: city.center.y - step
              }, {
                x: city.center.x + k * step * 0.35,
                y: city.center.y + k * step
              }, {
                x: city.center.x + k * step * 0.35,
                y: city.center.y - k * step
              }, {
                x: city.center.x,
                y: city.center.y + k * step
              }, {
                x: city.center.x,
                y: city.center.y - k * step
              }];
              for (var _i = 0, _tryPts = tryPts; _i < _tryPts.length; _i++) {
                var pt = _tryPts[_i];
                chosen = tryPlace(pt.x, pt.y, city.width, city.height, pad, boxes, bounds, true);
                if (chosen) {
                  boxes.push(toBox(chosen.x, chosen.y, city.width, city.height, pad));
                  break;
                }
              }
            }
          }
          if (!chosen) {
            // Soft bounds were too tight — search again without clamp (overlap=0 first).
            for (var _ring = 0; _ring <= maxRing && !chosen; _ring += 1) {
              var _angles = candidateAngles(_ring, Math.max(rightEdgeBias, 0.4));
              for (var _iterator3 = _createForOfIteratorHelperLoose(_angles), _step3; !(_step3 = _iterator3()).done;) {
                var _angle = _step3.value;
                var _dist = _ring * step;
                var _x = city.center.x + Math.cos(_angle) * _dist - step * 0.5;
                var _y = city.center.y + Math.sin(_angle) * _dist;
                chosen = tryPlace(_x, _y, city.width, city.height, pad, boxes, null, false);
                if (chosen) {
                  boxes.push(toBox(chosen.x, chosen.y, city.width, city.height, pad));
                  break;
                }
              }
            }
          }
          if (!chosen) {
            // Guaranteed unique slot left of center — never clamp into an occupied cell.
            for (var _k = 1; _k <= 400 && !chosen; _k += 1) {
              var _x2 = city.center.x - _k * step;
              var _y2 = city.center.y + ((placed.length + _k) % 5 - 2) * step * 0.55;
              chosen = tryPlace(_x2, _y2, city.width, city.height, pad, boxes, null, false);
              if (chosen) {
                boxes.push(toBox(chosen.x, chosen.y, city.width, city.height, pad));
              }
            }
          }
          if (!chosen) {
            // Absolute last resort (should be unreachable for normal city counts).
            var _x3 = city.center.x - (maxRing + 2 + placed.length) * step;
            var _y3 = city.center.y + placed.length * step;
            chosen = {
              x: _x3,
              y: _y3
            };
            boxes.push(toBox(chosen.x, chosen.y, city.width, city.height, pad));
          }
          placed.push({
            code: city.code,
            x: chosen.x,
            y: chosen.y,
            width: city.width,
            height: city.height
          });
        }
        return placed;
      }

      /** True when every pair of placements is non-overlapping (with pad). */
      function labelPlacementsOverlapFree(placements, pad) {
        if (pad === void 0) {
          pad = 3;
        }
        var boxes = placements.map(function (p) {
          return toBox(p.x, p.y, p.width, p.height, pad);
        });
        for (var i = 0; i < boxes.length; i += 1) {
          for (var j = i + 1; j < boxes.length; j += 1) {
            if (overlaps(boxes[i], boxes[j])) {
              return false;
            }
          }
        }
        return true;
      }

      /** Count overlapping pairs (for diagnostics / right-edge reports). */
      function countLabelPlacementOverlaps(placements, pad) {
        if (pad === void 0) {
          pad = 3;
        }
        var boxes = placements.map(function (p) {
          return toBox(p.x, p.y, p.width, p.height, pad);
        });
        var n = 0;
        for (var i = 0; i < boxes.length; i += 1) {
          for (var j = i + 1; j < boxes.length; j += 1) {
            if (overlaps(boxes[i], boxes[j])) {
              n += 1;
            }
          }
        }
        return n;
      }
      function labelPriorityForBorder(kind) {
        if (kind === 'own') {
          return 3;
        }
        if (kind === 'enemy') {
          return 2;
        }
        return 1;
      }

      /**
       * Soft layout bounds from city centers.
       * Hex×2 → wider margin so eastern plates can slide inland without stacking.
       */
      function boundsFromCityCenters(centers, fontSize) {
        if (centers.length === 0) {
          return null;
        }
        var minX = Number.POSITIVE_INFINITY;
        var maxX = Number.NEGATIVE_INFINITY;
        var minY = Number.POSITIVE_INFINITY;
        var maxY = Number.NEGATIVE_INFINITY;
        for (var _iterator4 = _createForOfIteratorHelperLoose(centers), _step4; !(_step4 = _iterator4()).done;) {
          var c = _step4.value;
          minX = Math.min(minX, c.x);
          maxX = Math.max(maxX, c.x);
          minY = Math.min(minY, c.y);
          maxY = Math.max(maxY, c.y);
        }
        var margin = Math.max(180, fontSize * 14);
        var rightPad = Math.max(260, fontSize * 20);
        return {
          minX: minX - margin,
          maxX: maxX + rightPad,
          minY: minY - margin,
          maxY: maxY + margin
        };
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/CityNamePlate.ts", ['cc'], function (exports) {
  var cclegacy;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
    }],
    execute: function () {
      exports('cityNamePlateSize', cityNamePlateSize);
      cclegacy._RF.push({}, "4ed50xlmNNFGqC2IRkO1Qhx", "CityNamePlate", undefined);
      /** Shared plate sizing (no Cocos deps — safe for Node tests). */

      /**
       * Base label size before mapScale compensation (previous base 10 → ×1.5).
       * Runtime: Math.max(CITY_LABEL_FONT_MIN, round(CITY_LABEL_FONT_BASE / max(scale, 0.45))).
       */
      var CITY_LABEL_FONT_BASE = exports('CITY_LABEL_FONT_BASE', 15);
      var CITY_LABEL_FONT_MIN = exports('CITY_LABEL_FONT_MIN', 12);
      var CITY_LABEL_FONT_DEFAULT = exports('CITY_LABEL_FONT_DEFAULT', 17);
      function cityNamePlateSize(name, fontSize) {
        return {
          width: Math.max(48, Math.round(name.length * fontSize * 0.95 + 16)),
          height: fontSize + 10
        };
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/CityPanel.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc'], function (exports) {
  var _applyDecoratedDescriptor, _inheritsLoose, _initializerDefineProperty, _assertThisInitialized, cclegacy, _decorator, Label, Component;
  return {
    setters: [function (module) {
      _applyDecoratedDescriptor = module.applyDecoratedDescriptor;
      _inheritsLoose = module.inheritsLoose;
      _initializerDefineProperty = module.initializerDefineProperty;
      _assertThisInitialized = module.assertThisInitialized;
    }, function (module) {
      cclegacy = module.cclegacy;
      _decorator = module._decorator;
      Label = module.Label;
      Component = module.Component;
    }],
    execute: function () {
      var _dec, _dec2, _dec3, _class, _class2, _descriptor, _descriptor2;
      cclegacy._RF.push({}, "467fakDLIZDj7UPs5NJOnBu", "CityPanel", undefined);
      var ccclass = _decorator.ccclass,
        property = _decorator.property;

      /** Cocos view for city info. Binds labels only — no rule math. */
      var CityPanel = exports('CityPanel', (_dec = ccclass('CityPanel'), _dec2 = property(Label), _dec3 = property(Label), _dec(_class = (_class2 = /*#__PURE__*/function (_Component) {
        _inheritsLoose(CityPanel, _Component);
        function CityPanel() {
          var _this;
          for (var _len = arguments.length, args = new Array(_len), _key = 0; _key < _len; _key++) {
            args[_key] = arguments[_key];
          }
          _this = _Component.call.apply(_Component, [this].concat(args)) || this;
          _initializerDefineProperty(_this, "titleLabel", _descriptor, _assertThisInitialized(_this));
          _initializerDefineProperty(_this, "bodyLabel", _descriptor2, _assertThisInitialized(_this));
          _this.session = null;
          _this.emptyText = '';
          _this.labels = {};
          return _this;
        }
        var _proto = CityPanel.prototype;
        _proto.bindSession = function bindSession(session, emptyText, labels) {
          this.session = session;
          this.emptyText = emptyText;
          this.labels = labels;
          this.refresh();
        };
        _proto.refresh = function refresh() {
          var _ref, _ref2, _view$ownerName, _this$labels$owner, _this$labels$gold;
          if (!this.session) {
            return;
          }
          var view = this.session.cityPanelView();
          if (this.titleLabel) {
            this.titleLabel.string = view.empty ? this.emptyText : view.name;
          }
          if (!this.bodyLabel) {
            return;
          }
          if (view.empty) {
            this.bodyLabel.string = this.emptyText;
            return;
          }
          var garrison = view.garrison.map(function (g) {
            return g.name;
          }).join(', ') || '-';
          var owner = (_ref = (_ref2 = (_view$ownerName = view.ownerName) != null ? _view$ownerName : view.ownerId) != null ? _ref2 : this.labels.neutralOwner) != null ? _ref : '-';
          this.bodyLabel.string = [((_this$labels$owner = this.labels.owner) != null ? _this$labels$owner : '소속') + ": " + owner, this.labels.population + ": " + view.population, ((_this$labels$gold = this.labels.gold) != null ? _this$labels$gold : '금') + ": " + view.gold, this.labels.morale + ": " + view.morale, this.labels.defense + ": " + view.defense, this.labels.commerce + ": " + view.commerce, this.labels.troops + ": " + view.troops, this.labels.food + ": " + view.food, this.labels.garrison + ": " + garrison].join('\n');
        };
        return CityPanel;
      }(Component), (_descriptor = _applyDecoratedDescriptor(_class2.prototype, "titleLabel", [_dec2], {
        configurable: true,
        enumerable: true,
        writable: true,
        initializer: function initializer() {
          return null;
        }
      }), _descriptor2 = _applyDecoratedDescriptor(_class2.prototype, "bodyLabel", [_dec3], {
        configurable: true,
        enumerable: true,
        writable: true,
        initializer: function initializer() {
          return null;
        }
      })), _class2)) || _class));
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/CityPanelLogic.ts", ['cc'], function (exports) {
  var cclegacy;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
    }],
    execute: function () {
      cclegacy._RF.push({}, "3a333J0fOJGY4TleXHX7efM", "CityPanelLogic", undefined);
      /** Presentation-only city panel model. No game-rule math. */
      var CityPanelLogic = exports('CityPanelLogic', /*#__PURE__*/function () {
        function CityPanelLogic() {}
        var _proto = CityPanelLogic.prototype;
        _proto.build = function build(state, cityCode) {
          var _runtime$factionId, _runtime$garrison, _city$name, _faction$name, _ref, _runtime$population, _runtime$morale, _ref2, _runtime$defense, _ref3, _runtime$commerce, _runtime$troops, _runtime$food, _ref4, _runtime$gold;
          if (!cityCode) {
            return emptyView();
          }
          var runtime = state.getCity(cityCode);
          var catalog = state.cityCatalog.get(cityCode);
          if (!runtime && !catalog) {
            return emptyView(cityCode);
          }
          var city = catalog;
          var ownerId = (_runtime$factionId = runtime == null ? void 0 : runtime.factionId) != null ? _runtime$factionId : null;
          var faction = ownerId ? state.getFaction(ownerId) : null;
          var garrison = ((_runtime$garrison = runtime == null ? void 0 : runtime.garrison) != null ? _runtime$garrison : []).map(function (code) {
            var _state$generalCatalog, _state$generalCatalog2;
            return {
              code: code,
              name: (_state$generalCatalog = (_state$generalCatalog2 = state.generalCatalog.get(code)) == null ? void 0 : _state$generalCatalog2.name) != null ? _state$generalCatalog : String(code)
            };
          });
          return {
            empty: false,
            code: cityCode,
            name: (_city$name = city == null ? void 0 : city.name) != null ? _city$name : cityCode,
            ownerId: ownerId,
            ownerName: (_faction$name = faction == null ? void 0 : faction.name) != null ? _faction$name : null,
            population: (_ref = (_runtime$population = runtime == null ? void 0 : runtime.population) != null ? _runtime$population : city == null ? void 0 : city.population) != null ? _ref : 0,
            morale: (_runtime$morale = runtime == null ? void 0 : runtime.morale) != null ? _runtime$morale : 0,
            defense: (_ref2 = (_runtime$defense = runtime == null ? void 0 : runtime.defense) != null ? _runtime$defense : city == null ? void 0 : city.defense) != null ? _ref2 : 0,
            commerce: (_ref3 = (_runtime$commerce = runtime == null ? void 0 : runtime.commerce) != null ? _runtime$commerce : city == null ? void 0 : city.commerce) != null ? _ref3 : 0,
            troops: (_runtime$troops = runtime == null ? void 0 : runtime.troops) != null ? _runtime$troops : 0,
            food: (_runtime$food = runtime == null ? void 0 : runtime.food) != null ? _runtime$food : 0,
            gold: (_ref4 = (_runtime$gold = runtime == null ? void 0 : runtime.gold) != null ? _runtime$gold : faction == null ? void 0 : faction.gold) != null ? _ref4 : 0,
            garrison: garrison
          };
        };
        return CityPanelLogic;
      }());
      function emptyView(code) {
        if (code === void 0) {
          code = '';
        }
        return {
          empty: true,
          code: code,
          name: '',
          ownerId: null,
          ownerName: null,
          population: 0,
          morale: 0,
          defense: 0,
          commerce: 0,
          troops: 0,
          food: 0,
          gold: 0,
          garrison: []
        };
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/CityState.ts", ['cc'], function () {
  var cclegacy;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
    }],
    execute: function () {
      cclegacy._RF.push({}, "17ffaBLZJZAB6f4mFtHIdv0", "CityState", undefined);
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/CocosJsonReader.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './JsonRepository.ts'], function (exports) {
  var _asyncToGenerator, _regeneratorRuntime, cclegacy, resources, JsonAsset, setJsonReader;
  return {
    setters: [function (module) {
      _asyncToGenerator = module.asyncToGenerator;
      _regeneratorRuntime = module.regeneratorRuntime;
    }, function (module) {
      cclegacy = module.cclegacy;
      resources = module.resources;
      JsonAsset = module.JsonAsset;
    }, function (module) {
      setJsonReader = module.setJsonReader;
    }],
    execute: function () {
      exports('installCocosJsonReader', installCocosJsonReader);
      cclegacy._RF.push({}, "754f4Rz7GpKEKrlG5t2W1UT", "CocosJsonReader", undefined);

      /**
       * Wire JsonRepository to Cocos resources under assets/resources/data/.
       * Call once at app boot before any loadJson.
       */
      function installCocosJsonReader() {
        setJsonReader( /*#__PURE__*/_asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee(relativePath) {
          var path;
          return _regeneratorRuntime().wrap(function _callee$(_context) {
            while (1) switch (_context.prev = _context.next) {
              case 0:
                path = "data/" + relativePath.replace(/\.json$/i, '');
                _context.next = 3;
                return new Promise(function (resolve, reject) {
                  resources.load(path, JsonAsset, function (err, asset) {
                    if (err || !asset) {
                      reject(err != null ? err : new Error("failed to load " + path));
                      return;
                    }
                    resolve(asset.json);
                  });
                });
              case 3:
                return _context.abrupt("return", _context.sent);
              case 4:
              case "end":
                return _context.stop();
            }
          }, _callee);
        })));
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/Command.ts", ['cc'], function () {
  var cclegacy;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
    }],
    execute: function () {
      cclegacy._RF.push({}, "53edaoO1cFDqbfCSIYHMd/A", "Command", undefined);
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/CommandPanel.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc'], function (exports) {
  var _applyDecoratedDescriptor, _inheritsLoose, _initializerDefineProperty, _assertThisInitialized, cclegacy, _decorator, Label, Component;
  return {
    setters: [function (module) {
      _applyDecoratedDescriptor = module.applyDecoratedDescriptor;
      _inheritsLoose = module.inheritsLoose;
      _initializerDefineProperty = module.initializerDefineProperty;
      _assertThisInitialized = module.assertThisInitialized;
    }, function (module) {
      cclegacy = module.cclegacy;
      _decorator = module._decorator;
      Label = module.Label;
      Component = module.Component;
    }],
    execute: function () {
      var _dec, _dec2, _class, _class2, _descriptor;
      cclegacy._RF.push({}, "70247FpeClG3aCiMF4z1rQz", "CommandPanel", undefined);
      var ccclass = _decorator.ccclass,
        property = _decorator.property;

      /** Cocos command draft panel. Forwards drafts to GameSession only. */
      var CommandPanel = exports('CommandPanel', (_dec = ccclass('CommandPanel'), _dec2 = property(Label), _dec(_class = (_class2 = /*#__PURE__*/function (_Component) {
        _inheritsLoose(CommandPanel, _Component);
        function CommandPanel() {
          var _this;
          for (var _len = arguments.length, args = new Array(_len), _key = 0; _key < _len; _key++) {
            args[_key] = arguments[_key];
          }
          _this = _Component.call.apply(_Component, [this].concat(args)) || this;
          _initializerDefineProperty(_this, "draftLabel", _descriptor, _assertThisInitialized(_this));
          _this.session = null;
          return _this;
        }
        var _proto = CommandPanel.prototype;
        _proto.bindSession = function bindSession(session) {
          this.session = session;
          this.refresh();
        };
        _proto.queueCommand = function queueCommand(type, generalCode, cityCode, target) {
          if (!this.session) {
            return;
          }
          this.session.addCommand({
            type: type,
            generalCode: generalCode,
            cityCode: cityCode,
            target: target
          });
          this.refresh();
        };
        _proto.clearCommands = function clearCommands() {
          var _this$session;
          (_this$session = this.session) == null || _this$session.clearCommands();
          this.refresh();
        };
        _proto.refresh = function refresh() {
          if (!this.session || !this.draftLabel) {
            return;
          }
          var cmds = this.session.plannedCommands();
          this.draftLabel.string = cmds.map(function (c) {
            var _c$cityCode, _c$generalCode;
            return c.type + " @" + ((_c$cityCode = c.cityCode) != null ? _c$cityCode : '-') + " #" + ((_c$generalCode = c.generalCode) != null ? _c$generalCode : '-');
          }).join('\n');
        };
        return CommandPanel;
      }(Component), _descriptor = _applyDecoratedDescriptor(_class2.prototype, "draftLabel", [_dec2], {
        configurable: true,
        enumerable: true,
        writable: true,
        initializer: function initializer() {
          return null;
        }
      }), _class2)) || _class));
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/CommandPanelLogic.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc'], function (exports) {
  var _extends, cclegacy;
  return {
    setters: [function (module) {
      _extends = module.extends;
    }, function (module) {
      cclegacy = module.cclegacy;
    }],
    execute: function () {
      cclegacy._RF.push({}, "040e9YOEUdK+K/1q9Fro6os", "CommandPanelLogic", undefined);
      /** Collects player command drafts and converts them for TurnEngine.plan. */
      var CommandPanelLogic = exports('CommandPanelLogic', /*#__PURE__*/function () {
        function CommandPanelLogic(allowedTypes) {
          this.drafts = [];
          this.allowedTypes = allowedTypes;
        }
        var _proto = CommandPanelLogic.prototype;
        _proto.clear = function clear() {
          this.drafts = [];
        };
        _proto.list = function list() {
          return this.drafts.slice();
        };
        _proto.add = function add(draft) {
          if (!this.allowedTypes.includes(draft.type)) {
            return false;
          }
          this.drafts.push(_extends({}, draft));
          return true;
        };
        _proto.toCommands = function toCommands() {
          return this.drafts.map(function (d) {
            return {
              type: d.type,
              factionId: d.factionId,
              generalCode: d.generalCode,
              cityCode: d.cityCode,
              target: d.target
            };
          });
        };
        return CommandPanelLogic;
      }());
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/DataLoader.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './BalanceConfig.ts', './JsonRepository.ts', './normalize.ts', './worldRules.ts'], function (exports) {
  var _asyncToGenerator, _regeneratorRuntime, _createForOfIteratorHelperLoose, cclegacy, resetBalanceCache, loadBalance, loadJson, normalizeGeneral, normalizeCity, resetWorldRulesCache, loadWorldRules;
  return {
    setters: [function (module) {
      _asyncToGenerator = module.asyncToGenerator;
      _regeneratorRuntime = module.regeneratorRuntime;
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
    }, function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      resetBalanceCache = module.resetBalanceCache;
      loadBalance = module.loadBalance;
    }, function (module) {
      loadJson = module.loadJson;
    }, function (module) {
      normalizeGeneral = module.normalizeGeneral;
      normalizeCity = module.normalizeCity;
    }, function (module) {
      resetWorldRulesCache = module.resetWorldRulesCache;
      loadWorldRules = module.loadWorldRules;
    }],
    execute: function () {
      exports('resetDataCaches', resetDataCaches);
      cclegacy._RF.push({}, "ade027DCQRBZqeNRim9uWrK", "DataLoader", undefined);
      /**
       * Loads and normalizes generals/cities from JSON only.
       */
      var DataLoader = exports('DataLoader', /*#__PURE__*/function () {
        function DataLoader() {
          this.generals = [];
          this.cities = [];
          this.report = {
            warnings: [],
            errors: []
          };
          this.balance = null;
          this.rules = null;
        }
        var _proto = DataLoader.prototype;
        _proto.loadAll = /*#__PURE__*/function () {
          var _loadAll = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee() {
            return _regeneratorRuntime().wrap(function _callee$(_context) {
              while (1) switch (_context.prev = _context.next) {
                case 0:
                  this.report = {
                    warnings: [],
                    errors: []
                  };
                  this.generals = [];
                  this.cities = [];
                  _context.prev = 3;
                  _context.next = 6;
                  return loadBalance();
                case 6:
                  this.balance = _context.sent;
                  _context.next = 9;
                  return loadWorldRules();
                case 9:
                  this.rules = _context.sent;
                  _context.next = 16;
                  break;
                case 12:
                  _context.prev = 12;
                  _context.t0 = _context["catch"](3);
                  this.report.errors.push("config load failed: " + String(_context.t0));
                  return _context.abrupt("return", this.report);
                case 16:
                  _context.next = 18;
                  return this.loadGenerals();
                case 18:
                  _context.next = 20;
                  return this.loadCities();
                case 20:
                  return _context.abrupt("return", this.report);
                case 21:
                case "end":
                  return _context.stop();
              }
            }, _callee, this, [[3, 12]]);
          }));
          function loadAll() {
            return _loadAll.apply(this, arguments);
          }
          return loadAll;
        }();
        _proto.loadGenerals = /*#__PURE__*/function () {
          var _loadGenerals = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee2() {
            var data, seen, out, _iterator, _step, _data$generals, raw;
            return _regeneratorRuntime().wrap(function _callee2$(_context2) {
              while (1) switch (_context2.prev = _context2.next) {
                case 0:
                  if (!(!this.balance || !this.rules)) {
                    _context2.next = 7;
                    break;
                  }
                  _context2.next = 3;
                  return loadBalance();
                case 3:
                  this.balance = _context2.sent;
                  _context2.next = 6;
                  return loadWorldRules();
                case 6:
                  this.rules = _context2.sent;
                case 7:
                  _context2.prev = 7;
                  _context2.next = 10;
                  return loadJson('generals_all_3000.json');
                case 10:
                  data = _context2.sent;
                  seen = new Set();
                  out = [];
                  _iterator = _createForOfIteratorHelperLoose((_data$generals = data.generals) != null ? _data$generals : []);
                case 14:
                  if ((_step = _iterator()).done) {
                    _context2.next = 23;
                    break;
                  }
                  raw = _step.value;
                  if (!seen.has(raw.무장코드)) {
                    _context2.next = 19;
                    break;
                  }
                  this.report.warnings.push({
                    code: raw.무장코드,
                    message: 'duplicate 무장코드 skipped'
                  });
                  return _context2.abrupt("continue", 21);
                case 19:
                  seen.add(raw.무장코드);
                  out.push(normalizeGeneral(raw, this.rules, this.balance, this.report.warnings));
                case 21:
                  _context2.next = 14;
                  break;
                case 23:
                  this.generals = out;
                  return _context2.abrupt("return", out);
                case 27:
                  _context2.prev = 27;
                  _context2.t0 = _context2["catch"](7);
                  this.report.errors.push("generals load failed: " + String(_context2.t0));
                  this.generals = [];
                  return _context2.abrupt("return", []);
                case 32:
                case "end":
                  return _context2.stop();
              }
            }, _callee2, this, [[7, 27]]);
          }));
          function loadGenerals() {
            return _loadGenerals.apply(this, arguments);
          }
          return loadGenerals;
        }();
        _proto.loadCities = /*#__PURE__*/function () {
          var _loadCities = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee3() {
            var data, seen, out, _iterator2, _step2, _data$cities, raw;
            return _regeneratorRuntime().wrap(function _callee3$(_context3) {
              while (1) switch (_context3.prev = _context3.next) {
                case 0:
                  if (!(!this.balance || !this.rules)) {
                    _context3.next = 7;
                    break;
                  }
                  _context3.next = 3;
                  return loadBalance();
                case 3:
                  this.balance = _context3.sent;
                  _context3.next = 6;
                  return loadWorldRules();
                case 6:
                  this.rules = _context3.sent;
                case 7:
                  _context3.prev = 7;
                  _context3.next = 10;
                  return loadJson('cities_all.json');
                case 10:
                  data = _context3.sent;
                  seen = new Set();
                  out = [];
                  _iterator2 = _createForOfIteratorHelperLoose((_data$cities = data.cities) != null ? _data$cities : []);
                case 14:
                  if ((_step2 = _iterator2()).done) {
                    _context3.next = 23;
                    break;
                  }
                  raw = _step2.value;
                  if (!seen.has(raw.도시코드)) {
                    _context3.next = 19;
                    break;
                  }
                  this.report.warnings.push({
                    code: raw.도시코드,
                    message: 'duplicate 도시코드 skipped'
                  });
                  return _context3.abrupt("continue", 21);
                case 19:
                  seen.add(raw.도시코드);
                  out.push(normalizeCity(raw, this.rules, this.balance, this.report.warnings));
                case 21:
                  _context3.next = 14;
                  break;
                case 23:
                  this.cities = out;
                  return _context3.abrupt("return", out);
                case 27:
                  _context3.prev = 27;
                  _context3.t0 = _context3["catch"](7);
                  this.report.errors.push("cities load failed: " + String(_context3.t0));
                  this.cities = [];
                  return _context3.abrupt("return", []);
                case 32:
                case "end":
                  return _context3.stop();
              }
            }, _callee3, this, [[7, 27]]);
          }));
          function loadCities() {
            return _loadCities.apply(this, arguments);
          }
          return loadCities;
        }();
        _proto.getByWorld = function getByWorld(world) {
          return {
            generals: this.generals.filter(function (g) {
              return g.world === world;
            }),
            cities: this.cities.filter(function (c) {
              return c.world === world;
            })
          };
        };
        _proto.getAllGenerals = function getAllGenerals() {
          return this.generals.slice();
        };
        _proto.getAllCities = function getAllCities() {
          return this.cities.slice();
        };
        _proto.getReport = function getReport() {
          return this.report;
        };
        return DataLoader;
      }());

      /** Test helper to clear config caches between runs. */
      function resetDataCaches() {
        resetBalanceCache();
        resetWorldRulesCache();
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/Domestic.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './DomesticBudget.ts', './OfficerPower.ts', './DomesticSuccess.ts'], function (exports) {
  var _createForOfIteratorHelperLoose, cclegacy, canSpendDomesticAction, domesticStatTriple, officerPower, domesticEffectGain, domesticSuccessRate;
  return {
    setters: [function (module) {
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
    }, function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      canSpendDomesticAction = module.canSpendDomesticAction;
    }, function (module) {
      domesticStatTriple = module.domesticStatTriple;
      officerPower = module.officerPower;
      domesticEffectGain = module.domesticEffectGain;
    }, function (module) {
      domesticSuccessRate = module.domesticSuccessRate;
    }],
    execute: function () {
      cclegacy._RF.push({}, "38fd8pbRi1K3qvQUSIMlShe", "Domestic", undefined);
      function clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
      }
      var ROLLED_TYPES = new Set(['농업개발', '상업개발', '방어강화', '치수', '선정', '훈련', '징병', '포상', '시장거래', '첩보']);

      /**
       * Domestic commands — officerPower 50/25/25 + loyalty; city action budget.
       * Optional rng: when provided, rolled commands use domesticSuccessRate.
       */
      var Domestic = exports('Domestic', /*#__PURE__*/function () {
        function Domestic() {}
        Domestic.apply = function apply(state, cmd, balance, rng) {
          if (!cmd.cityCode) {
            return {
              command: cmd,
              ok: false,
              message: 'cityCode required'
            };
          }
          var city = state.getCity(cmd.cityCode);
          if (!city) {
            return {
              command: cmd,
              ok: false,
              message: "unknown city " + cmd.cityCode
            };
          }
          if (city.factionId !== cmd.factionId) {
            return {
              command: cmd,
              ok: false,
              message: 'city not owned by faction'
            };
          }
          if (cmd.type === '무장보내기') {
            return this.applyMoveOfficer(state, cmd, balance);
          }
          if (cmd.type === '물자보내기') {
            return this.applyTransferGoods(state, cmd, balance);
          }
          if (!canSpendDomesticAction(city.actionsLeft)) {
            return {
              command: cmd,
              ok: false,
              message: 'no domestic actions left'
            };
          }
          var officerCode = this.resolveOfficer(state, cmd);
          if (officerCode === null) {
            return {
              command: cmd,
              ok: false,
              message: 'no domestic officer in city'
            };
          }
          var catalog = state.generalCatalog.get(officerCode);
          var officer = state.getGeneral(officerCode);
          if (!catalog || !officer) {
            return {
              command: cmd,
              ok: false,
              message: "officer catalog missing " + officerCode
            };
          }
          var skip = new Set(['부상', '이탈', '포로', '투옥', '은닉', '재야', '출진']);
          if (skip.has(officer.status)) {
            return {
              command: cmd,
              ok: false,
              message: "officer status blocks domestic: " + officer.status
            };
          }
          var triple = domesticStatTriple(cmd.type, catalog.stats);
          var power = triple ? officerPower(triple.s1, triple.s2, triple.s3, officer.loyalty, balance) : 0;

          // Spend action after qualification (실패 굴림도 소모).
          city.actionsLeft -= 1;
          if (ROLLED_TYPES.has(cmd.type) && rng) {
            var rate = domesticSuccessRate(power, balance);
            var roll = rng.next();
            if (roll >= rate) {
              return {
                command: cmd,
                ok: false,
                message: cmd.type + " failed rate=" + rate.toFixed(3) + " roll=" + roll.toFixed(3) + " (actions " + city.actionsLeft + "/" + city.actionsMax + ")"
              };
            }
          }
          var eco = balance.economy;
          var dom = balance.domestic;
          switch (cmd.type) {
            case '농업개발':
              {
                var gain = domesticEffectGain(cmd.type, catalog.stats, officer.loyalty, balance);
                city.food += gain;
                return {
                  command: cmd,
                  ok: true,
                  message: "\uB18D\uC5C5\uAC1C\uBC1C +" + gain + " food (officer " + officerCode + ", left " + city.actionsLeft + "/" + city.actionsMax + ")"
                };
              }
            case '상업개발':
              {
                var _gain = domesticEffectGain(cmd.type, catalog.stats, officer.loyalty, balance);
                city.commerce = clamp(city.commerce + _gain, dom.statClampMin, dom.statClampMax);
                return {
                  command: cmd,
                  ok: true,
                  message: "\uC0C1\uC5C5\uAC1C\uBC1C commerce=" + city.commerce + " (officer " + officerCode + ")"
                };
              }
            case '방어강화':
              {
                var _gain2 = domesticEffectGain(cmd.type, catalog.stats, officer.loyalty, balance);
                city.defense = clamp(city.defense + _gain2, dom.statClampMin, dom.statClampMax);
                return {
                  command: cmd,
                  ok: true,
                  message: "\uBC29\uC5B4\uAC15\uD654 defense=" + city.defense + " (officer " + officerCode + ")"
                };
              }
            case '치수':
              {
                var _gain3 = domesticEffectGain(cmd.type, catalog.stats, officer.loyalty, balance);
                city.flood = clamp(city.flood + _gain3, dom.statClampMin, dom.statClampMax);
                return {
                  command: cmd,
                  ok: true,
                  message: "\uCE58\uC218 flood=" + city.flood + " (officer " + officerCode + ")"
                };
              }
            case '선정':
              {
                var _gain4 = domesticEffectGain(cmd.type, catalog.stats, officer.loyalty, balance);
                city.morale = clamp(city.morale + _gain4, dom.moraleMin, dom.moraleMax);
                return {
                  command: cmd,
                  ok: true,
                  message: "\uC120\uC815 morale=" + city.morale + " (officer " + officerCode + ")"
                };
              }
            case '훈련':
              {
                var _gain5 = domesticEffectGain(cmd.type, catalog.stats, officer.loyalty, balance);
                city.training = clamp(city.training + _gain5, 0, 100);
                return {
                  command: cmd,
                  ok: true,
                  message: "\uD6C8\uB828 training=" + city.training + " (officer " + officerCode + ")"
                };
              }
            case '징병':
              {
                var _dom$conscriptMoraleP;
                var amount = this.resolveConscriptAmount(cmd, balance);
                var popLoss = amount * eco.conscriptRatio;
                if (city.population < popLoss) {
                  // Refund action — start failed
                  city.actionsLeft += 1;
                  return {
                    command: cmd,
                    ok: false,
                    message: 'insufficient population for conscript'
                  };
                }
                city.population -= popLoss;
                city.troops += amount;
                city.morale = clamp(city.morale - ((_dom$conscriptMoraleP = dom.conscriptMoralePenalty) != null ? _dom$conscriptMoraleP : 2), dom.moraleMin, dom.moraleMax);
                var faction = state.getFaction(cmd.factionId);
                if (faction) {
                  faction.troopsTotal += amount;
                }
                return {
                  command: cmd,
                  ok: true,
                  message: "\uC9D5\uBCD1 +" + amount + " troops, population -" + popLoss
                };
              }
            case '포상':
              {
                var _dom$rewardGold, _dom$rewardLoyaltyGai;
                var rewardGold = (_dom$rewardGold = dom.rewardGold) != null ? _dom$rewardGold : 50;
                var loyaltyGain = (_dom$rewardLoyaltyGai = dom.rewardLoyaltyGain) != null ? _dom$rewardLoyaltyGai : 8;
                if (city.gold < rewardGold) {
                  city.actionsLeft += 1;
                  return {
                    command: cmd,
                    ok: false,
                    message: 'insufficient city gold for reward'
                  };
                }
                var targetCode = cmd.target ? Number(cmd.target) : officerCode;
                var target = state.getGeneral(targetCode);
                if (!target || target.factionId !== cmd.factionId || target.cityCode !== city.code) {
                  city.actionsLeft += 1;
                  return {
                    command: cmd,
                    ok: false,
                    message: 'invalid reward target'
                  };
                }
                city.gold -= rewardGold;
                target.loyalty = clamp(target.loyalty + loyaltyGain, balance.recruit.loyaltyMin, balance.recruit.loyaltyMax);
                return {
                  command: cmd,
                  ok: true,
                  message: "\uD3EC\uC0C1 target=" + targetCode + " loyalty=" + target.loyalty
                };
              }
            case '시장거래':
              {
                var _dom$marketSpread, _cmd$amountGold;
                // Simple: buy food with gold or sell food for gold using marketSpread.
                var spread = (_dom$marketSpread = dom.marketSpread) != null ? _dom$marketSpread : 0.1;
                var _amount = (_cmd$amountGold = cmd.amountGold) != null ? _cmd$amountGold : 0;
                if (_amount > 0) {
                  if (city.gold < _amount) {
                    city.actionsLeft += 1;
                    return {
                      command: cmd,
                      ok: false,
                      message: 'insufficient gold for market buy'
                    };
                  }
                  city.gold -= _amount;
                  city.food += Math.floor(_amount * (1 - spread));
                } else if (cmd.amountFood && cmd.amountFood > 0) {
                  if (city.food < cmd.amountFood) {
                    city.actionsLeft += 1;
                    return {
                      command: cmd,
                      ok: false,
                      message: 'insufficient food for market sell'
                    };
                  }
                  city.food -= cmd.amountFood;
                  city.gold += Math.floor(cmd.amountFood * (1 - spread));
                } else {
                  city.actionsLeft += 1;
                  return {
                    command: cmd,
                    ok: false,
                    message: 'market requires amountGold or amountFood'
                  };
                }
                return {
                  command: cmd,
                  ok: true,
                  message: "\uC2DC\uC7A5\uAC70\uB798 gold=" + city.gold + " food=" + city.food
                };
              }
            default:
              city.actionsLeft += 1;
              return {
                command: cmd,
                ok: false,
                message: "not a domestic numeric command: " + cmd.type
              };
          }
        };
        Domestic.previewFarmGain = function previewFarmGain(politics, intel, charm, loyalty, farmCoef, balance) {
          var power = officerPower(politics, intel, charm, loyalty, balance);
          return Math.floor(power * farmCoef);
        };
        Domestic.previewTradeGain = function previewTradeGain(politics, charm, intel, loyalty, tradeCoef, balance) {
          var power = officerPower(politics, charm, intel, loyalty, balance);
          return Math.floor(power * tradeCoef);
        };
        Domestic.previewDefenseGain = function previewDefenseGain(science, intel, politics, loyalty, defenseCoef, balance) {
          var power = officerPower(science, intel, politics, loyalty, balance);
          return Math.floor(power * defenseCoef);
        };
        Domestic.previewTax = function previewTax(commerce, population, taxCoef) {
          return Math.floor(commerce * population * taxCoef);
        };
        Domestic.previewFoodConsume = function previewFoodConsume(population, foodPerCapita) {
          return population * foodPerCapita;
        };
        Domestic.applyMoveOfficer = function applyMoveOfficer(state, cmd, balance) {
          var _balance$domestic$gar;
          if (!cmd.cityCode || !cmd.targetCityCode || cmd.generalCode === undefined) {
            return {
              command: cmd,
              ok: false,
              message: '무장보내기 requires generalCode, cityCode, targetCityCode'
            };
          }
          var from = state.getCity(cmd.cityCode);
          var to = state.getCity(cmd.targetCityCode);
          if (!from || !to) {
            return {
              command: cmd,
              ok: false,
              message: 'unknown city'
            };
          }
          if (from.factionId !== cmd.factionId || to.factionId !== cmd.factionId) {
            return {
              command: cmd,
              ok: false,
              message: 'both cities must be owned'
            };
          }
          if (from.code === to.code) {
            return {
              command: cmd,
              ok: false,
              message: 'same city'
            };
          }
          if (!canSpendDomesticAction(from.actionsLeft)) {
            return {
              command: cmd,
              ok: false,
              message: 'no domestic actions left'
            };
          }
          var max = (_balance$domestic$gar = balance.domestic.garrisonMax) != null ? _balance$domestic$gar : 12;
          if (to.garrison.length >= max) {
            return {
              command: cmd,
              ok: false,
              message: "destination garrison full (" + max + ")"
            };
          }
          var g = state.getGeneral(cmd.generalCode);
          if (!g || g.cityCode !== from.code || g.factionId !== cmd.factionId || g.status !== '대기') {
            return {
              command: cmd,
              ok: false,
              message: 'officer not available to move'
            };
          }
          from.actionsLeft -= 1;
          from.garrison = from.garrison.filter(function (c) {
            return c !== cmd.generalCode;
          });
          to.garrison.push(cmd.generalCode);
          g.cityCode = to.code;
          if (from.governorCode === cmd.generalCode) {
            from.governorCode = null;
          }
          return {
            command: cmd,
            ok: true,
            message: "\uBB34\uC7A5\uBCF4\uB0B4\uAE30 " + cmd.generalCode + " \u2192 " + to.code
          };
        };
        Domestic.applyTransferGoods = function applyTransferGoods(state, cmd, balance) {
          var _cmd$amountGold2, _cmd$amountFood, _cmd$amountTroops, _balance$domestic$tra;
          if (!cmd.cityCode || !cmd.targetCityCode) {
            return {
              command: cmd,
              ok: false,
              message: '물자보내기 requires cityCode, targetCityCode'
            };
          }
          var from = state.getCity(cmd.cityCode);
          var to = state.getCity(cmd.targetCityCode);
          if (!from || !to) {
            return {
              command: cmd,
              ok: false,
              message: 'unknown city'
            };
          }
          if (from.factionId !== cmd.factionId || to.factionId !== cmd.factionId) {
            return {
              command: cmd,
              ok: false,
              message: 'both cities must be owned'
            };
          }
          if (!canSpendDomesticAction(from.actionsLeft)) {
            return {
              command: cmd,
              ok: false,
              message: 'no domestic actions left'
            };
          }
          var gold = Math.max(0, (_cmd$amountGold2 = cmd.amountGold) != null ? _cmd$amountGold2 : 0);
          var food = Math.max(0, (_cmd$amountFood = cmd.amountFood) != null ? _cmd$amountFood : 0);
          var troops = Math.max(0, (_cmd$amountTroops = cmd.amountTroops) != null ? _cmd$amountTroops : 0);
          if (gold + food + troops <= 0) {
            return {
              command: cmd,
              ok: false,
              message: 'transfer amounts all zero'
            };
          }
          if (from.gold < gold || from.food < food || from.troops < troops) {
            return {
              command: cmd,
              ok: false,
              message: 'insufficient resources'
            };
          }
          var officerCode = this.resolveOfficer(state, cmd);
          if (officerCode === null) {
            return {
              command: cmd,
              ok: false,
              message: 'no domestic officer in city'
            };
          }
          from.actionsLeft -= 1;
          var lossRate = (_balance$domestic$tra = balance.domestic.transferRemoteLoss) != null ? _balance$domestic$tra : 0.05;
          from.gold -= gold;
          from.food -= food;
          from.troops -= troops;
          var arriveGold = Math.floor(gold * (1 - lossRate));
          var arriveFood = Math.floor(food * (1 - lossRate));
          var arriveTroops = Math.floor(troops * (1 - lossRate));
          to.gold += arriveGold;
          to.food += arriveFood;
          to.troops += arriveTroops;
          return {
            command: cmd,
            ok: true,
            message: "\uBB3C\uC790\uBCF4\uB0B4\uAE30 \u2192 " + to.code + " gold+" + arriveGold + " food+" + arriveFood + " troops+" + arriveTroops
          };
        };
        Domestic.resolveConscriptAmount = function resolveConscriptAmount(cmd, balance) {
          if (cmd.target !== undefined && cmd.target !== '') {
            var parsed = Number(cmd.target);
            if (!Number.isNaN(parsed) && parsed > 0) {
              return parsed;
            }
          }
          return balance.domestic.defaultConscriptAmount;
        };
        Domestic.resolveOfficer = function resolveOfficer(state, cmd) {
          var city = state.getCity(cmd.cityCode);
          if (!city) {
            return null;
          }
          if (cmd.generalCode !== undefined) {
            var g = state.getGeneral(cmd.generalCode);
            if (!g || g.cityCode !== city.code || g.factionId !== cmd.factionId) {
              return null;
            }
            return cmd.generalCode;
          }

          // Highest primary (s1) for this command among garrison.
          var bestCode = null;
          var bestScore = -1;
          for (var _iterator = _createForOfIteratorHelperLoose(city.garrison), _step; !(_step = _iterator()).done;) {
            var code = _step.value;
            var cat = state.generalCatalog.get(code);
            var st = state.getGeneral(code);
            if (!cat || !st || st.factionId !== cmd.factionId) {
              continue;
            }
            if (st.status !== '대기') {
              continue;
            }
            var triple = domesticStatTriple(cmd.type, cat.stats);
            var score = triple ? triple.s1 : Math.max(cat.stats.intel, cat.stats.politics);
            if (score > bestScore) {
              bestScore = score;
              bestCode = code;
            }
          }
          return bestCode;
        };
        return Domestic;
      }());
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/DomesticBudget.ts", ['cc'], function (exports) {
  var cclegacy;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
    }],
    execute: function () {
      exports({
        canSpendDomesticAction: canSpendDomesticAction,
        domesticActionsMax: domesticActionsMax
      });
      cclegacy._RF.push({}, "f2a2cLDni9FTJj2B8WbAHJp", "DomesticBudget", undefined);
      /**
       * actionsMax = baseActionsPerTurn + floor(governorPolitics / politicsDivisor)
       * Default divisor 200 (e.g. politics 400 → +2, 999 → +4). No governor → base only.
       */
      function domesticActionsMax(governorPolitics, balance) {
        var _balance$domestic$bas, _balance$domestic$pol;
        var base = (_balance$domestic$bas = balance.domestic.baseActionsPerTurn) != null ? _balance$domestic$bas : 10;
        var div = (_balance$domestic$pol = balance.domestic.politicsDivisor) != null ? _balance$domestic$pol : 200;
        if (governorPolitics == null || !Number.isFinite(governorPolitics)) {
          return base;
        }
        var p = Math.max(0, Math.floor(governorPolitics));
        return base + Math.floor(p / div);
      }
      function canSpendDomesticAction(actionsLeft) {
        return actionsLeft > 0;
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/DomesticConfirmPanel.ts", ['cc', './SceneUiUtil.ts', './Rtk14HudBuilder.ts', './Rtk14UiTheme.ts'], function (exports) {
  var cclegacy, Node, Label, UITransform, ensureLabel, ensurePanelButton, paintDomesticChrome, styleMenuSlatButton, ensureWatermarkTitle, rtkColor, RTK14;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
      Node = module.Node;
      Label = module.Label;
      UITransform = module.UITransform;
    }, function (module) {
      ensureLabel = module.ensureLabel;
      ensurePanelButton = module.ensurePanelButton;
    }, function (module) {
      paintDomesticChrome = module.paintDomesticChrome;
      styleMenuSlatButton = module.styleMenuSlatButton;
    }, function (module) {
      ensureWatermarkTitle = module.ensureWatermarkTitle;
      rtkColor = module.rtkColor;
      RTK14 = module.RTK14;
    }],
    execute: function () {
      exports('buildDomesticConfirmPanel', buildDomesticConfirmPanel);
      cclegacy._RF.push({}, "3777fu99kZEQo2pIVYWyJul", "DomesticConfirmPanel", undefined);
      var W = 420;
      var H = 280;

      /** Proceed / Cancel confirm dialog for domestic commands (모사 성공률 포함). */
      function buildDomesticConfirmPanel(parent, nodeName) {
        if (nodeName === void 0) {
          nodeName = 'DomesticConfirm';
        }
        var root = parent.getChildByName(nodeName);
        if (root) {
          root.destroy();
        }
        root = new Node(nodeName);
        parent.addChild(root);
        paintDomesticChrome(root, W, H);
        ensureWatermarkTitle(root, 'ConfirmWm', '확인', 72);
        root.setPosition(0, 40, 0);
        root.active = false;
        var titleLabel = ensureLabel(root, 'ConfirmTitle', '내정 확인', 0, 18);
        titleLabel.node.setPosition(0, H / 2 - 36, 0);
        titleLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
        titleLabel.color = rtkColor(RTK14.goldLight, 255);
        var titleUt = titleLabel.node.getComponent(UITransform);
        if (titleUt) {
          titleUt.setContentSize(W - 40, 28);
        }
        var bodyLabel = ensureLabel(root, 'ConfirmBody', '', 0, 14);
        bodyLabel.node.setPosition(0, 20, 0);
        bodyLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        bodyLabel.verticalAlign = Label.VerticalAlign.CENTER;
        bodyLabel.overflow = Label.Overflow.CLAMP;
        bodyLabel.color = rtkColor(RTK14.ink, 255);
        var bodyUt = bodyLabel.node.getComponent(UITransform);
        if (bodyUt) {
          bodyUt.setContentSize(W - 48, 140);
          bodyUt.setAnchorPoint(0.5, 0.5);
        }
        var proceedButton = ensurePanelButton(root, 'ProceedBtn', '진행', 0, 140, 36, rtkColor(RTK14.boxFillDark, 240));
        styleMenuSlatButton(proceedButton, '진행', 140, 36, true);
        proceedButton.setPosition(-80, -H / 2 + 48, 0);
        var cancelButton = ensurePanelButton(root, 'CancelBtn', '취소', 0, 140, 36, rtkColor(RTK14.boxFillDark, 220));
        styleMenuSlatButton(cancelButton, '취소', 140, 36, false);
        cancelButton.setPosition(80, -H / 2 + 48, 0);
        return {
          root: root,
          titleLabel: titleLabel,
          bodyLabel: bodyLabel,
          proceedButton: proceedButton,
          cancelButton: cancelButton,
          setContent: function setContent(title, body) {
            titleLabel.string = title;
            bodyLabel.string = body;
          },
          show: function show() {
            root.active = true;
          },
          hide: function hide() {
            root.active = false;
          }
        };
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/DomesticScroll.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc'], function (exports) {
  var _createForOfIteratorHelperLoose, cclegacy, Node, Layers, UITransform, Mask, ScrollView, Vec2;
  return {
    setters: [function (module) {
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
    }, function (module) {
      cclegacy = module.cclegacy;
      Node = module.Node;
      Layers = module.Layers;
      UITransform = module.UITransform;
      Mask = module.Mask;
      ScrollView = module.ScrollView;
      Vec2 = module.Vec2;
    }],
    execute: function () {
      exports({
        clearScrollContent: clearScrollContent,
        createDomesticScroll: createDomesticScroll,
        layoutScrollColumn: layoutScrollColumn
      });
      cclegacy._RF.push({}, "e7f497b3HdPPY1NqvvjBxJU", "DomesticScroll", undefined);
      /**
       * Cocos 3.8 ScrollView + Mask helper for domestic left rail / officer lists.
       * Content grows downward (negative Y); ScrollView vertical.
       */
      function createDomesticScroll(parent, name, viewWidth, viewHeight) {
        var root = parent.getChildByName(name);
        if (root) {
          root.destroy();
        }
        root = new Node(name);
        root.layer = Layers.Enum.UI_2D;
        parent.addChild(root);
        var rootUt = root.addComponent(UITransform);
        rootUt.setContentSize(viewWidth, viewHeight);
        rootUt.setAnchorPoint(0.5, 0.5);
        var view = new Node('view');
        view.layer = Layers.Enum.UI_2D;
        root.addChild(view);
        var viewUt = view.addComponent(UITransform);
        viewUt.setContentSize(viewWidth, viewHeight);
        viewUt.setAnchorPoint(0.5, 0.5);
        view.addComponent(Mask);
        var content = new Node('content');
        content.layer = Layers.Enum.UI_2D;
        view.addChild(content);
        var contentUt = content.addComponent(UITransform);
        contentUt.setContentSize(viewWidth, viewHeight);
        contentUt.setAnchorPoint(0.5, 1);
        var scroll = root.addComponent(ScrollView);
        scroll.vertical = true;
        scroll.horizontal = false;
        scroll.inertia = true;
        scroll.brake = 0.75;
        scroll.elastic = true;
        scroll.content = content;
        scroll.view = viewUt;
        scroll.scrollToOffset(new Vec2(0, 0), 0);
        return {
          root: root,
          content: content,
          scroll: scroll,
          viewHeight: viewHeight,
          viewWidth: viewWidth
        };
      }

      /** Layout children top→bottom inside scroll content; returns total content height. */
      function layoutScrollColumn(content, viewWidth, itemGap, topPad, bottomPad) {
        if (topPad === void 0) {
          topPad = 4;
        }
        if (bottomPad === void 0) {
          bottomPad = 8;
        }
        var children = content.children.slice();
        var y = -topPad;
        for (var _iterator = _createForOfIteratorHelperLoose(children), _step; !(_step = _iterator()).done;) {
          var _ut$contentSize$heigh;
          var child = _step.value;
          var ut = child.getComponent(UITransform);
          var h = (_ut$contentSize$heigh = ut == null ? void 0 : ut.contentSize.height) != null ? _ut$contentSize$heigh : 28;
          child.setPosition(0, y - h / 2, 0);
          y -= h + itemGap;
        }
        var total = Math.max(1, -y + bottomPad);
        var cut = content.getComponent(UITransform);
        if (cut) {
          cut.setContentSize(viewWidth, total);
          cut.setAnchorPoint(0.5, 1);
        }
        content.setPosition(0, total / 2 > 0 ? 0 : 0, 0);
        // Pin content top to view top
        content.setPosition(0, 0, 0);
        return total;
      }
      function clearScrollContent(content) {
        content.removeAllChildren();
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/DomesticSuccess.ts", ['cc'], function (exports) {
  var cclegacy;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
    }],
    execute: function () {
      exports({
        advisorAdvice: advisorAdvice,
        advisorErrorMax: advisorErrorMax,
        advisorShownRate: advisorShownRate,
        domesticSuccessRate: domesticSuccessRate
      });
      cclegacy._RF.push({}, "ce0e55y1axJR7QF1LmrczFP", "DomesticSuccess", undefined);
      function clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
      }

      /**
       * successRate = clamp(base + scale * power / (power + difficulty), min, max)
       * Default: 0.15 + 0.80 * p/(p+400) → power 585 ≈ 0.625
       */
      function domesticSuccessRate(power, balance) {
        var _d$successDifficultyD, _d$successBase, _d$successScale, _d$successRateMin, _d$successRateMax;
        var d = balance.domestic;
        var difficulty = (_d$successDifficultyD = d.successDifficultyDefault) != null ? _d$successDifficultyD : 400;
        var base = (_d$successBase = d.successBase) != null ? _d$successBase : 0.15;
        var scale = (_d$successScale = d.successScale) != null ? _d$successScale : 0.8;
        var min = (_d$successRateMin = d.successRateMin) != null ? _d$successRateMin : 0.05;
        var max = (_d$successRateMax = d.successRateMax) != null ? _d$successRateMax : 0.95;
        var p = Math.max(0, power);
        return clamp(base + scale * (p / (p + difficulty)), min, max);
      }

      /** Advisor display noise span: (999 - intel) / 999 * advisorErrorSpan */
      function advisorErrorMax(advisorIntel, balance) {
        var _balance$domestic$adv;
        var span = (_balance$domestic$adv = balance.domestic.advisorErrorSpan) != null ? _balance$domestic$adv : 0.3;
        var intel = Math.max(0, Math.min(999, advisorIntel));
        return Math.max(0, (999 - intel) / 999 * span);
      }
      function advisorShownRate(trueRate, advisorIntel, noise01, balance) {
        var err = advisorErrorMax(advisorIntel, balance);
        var noise = (noise01 * 2 - 1) * err;
        return clamp(trueRate + noise, 0, 1);
      }
      function advisorAdvice(shownRate, balance) {
        var _balance$domestic$adv2, _balance$domestic$adv3;
        var rec = (_balance$domestic$adv2 = balance.domestic.advisorAdviceRecommend) != null ? _balance$domestic$adv2 : 0.5;
        var disc = (_balance$domestic$adv3 = balance.domestic.advisorAdviceDiscourage) != null ? _balance$domestic$adv3 : 0.3;
        if (shownRate >= rec) {
          return '추천';
        }
        if (shownRate < disc) {
          return '비추천';
        }
        return '보통';
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/Economy.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './DomesticBudget.ts', './Recovery.ts'], function (exports) {
  var _createForOfIteratorHelperLoose, cclegacy, domesticActionsMax, Recovery;
  return {
    setters: [function (module) {
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
    }, function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      domesticActionsMax = module.domesticActionsMax;
    }, function (module) {
      Recovery = module.Recovery;
    }],
    execute: function () {
      cclegacy._RF.push({}, "9cad83KkulHEY/aJyOJQkGr", "Economy", undefined);
      /**
       * End-of-turn economy: tax → city.gold, food, morale, injury recovery.
       * Then refresh city action budgets for the next turn and re-aggregate faction totals.
       */
      var Economy = exports('Economy', /*#__PURE__*/function () {
        function Economy() {}
        Economy.settle = function settle(state, balance, rules) {
          var notes = [];
          var taxByFaction = {};
          var foodConsumedByCity = {};
          var eco = balance.economy;
          var dom = balance.domestic;
          if (!rules.settle.enabled) {
            notes.push('settle disabled');
            return {
              notes: notes,
              taxByFaction: taxByFaction,
              foodConsumedByCity: foodConsumedByCity
            };
          }
          if (rules.settle.applyTax) {
            for (var _iterator = _createForOfIteratorHelperLoose(state.cities.values()), _step; !(_step = _iterator()).done;) {
              var _taxByFaction$city$fa;
              var city = _step.value;
              if (!city.factionId) {
                continue;
              }
              var tax = Math.floor(city.commerce * city.population * eco.taxCoef);
              city.gold += tax;
              taxByFaction[city.factionId] = ((_taxByFaction$city$fa = taxByFaction[city.factionId]) != null ? _taxByFaction$city$fa : 0) + tax;
            }
            notes.push('tax applied');
          } else {
            notes.push('tax deferred');
          }
          if (rules.settle.applyFood) {
            for (var _iterator2 = _createForOfIteratorHelperLoose(state.cities.values()), _step2; !(_step2 = _iterator2()).done;) {
              var _city = _step2.value;
              if (!_city.factionId) {
                continue;
              }
              var consume = _city.population * eco.foodPerCapita;
              _city.food -= consume;
              foodConsumedByCity[_city.code] = consume;
              if (_city.food < 0 && rules.settle.applyMorale) {
                _city.morale = Math.max(dom.moraleMin, _city.morale - dom.foodShortageMoralePenalty);
                notes.push("morale penalty at " + _city.code);
              }
            }
            notes.push('food applied');
          } else {
            notes.push('food deferred');
          }
          if (rules.settle.applyInjuryRecovery) {
            var recovered = 0;
            var healed = 0;
            var rate = balance.battle.recoveryRate;
            for (var _iterator3 = _createForOfIteratorHelperLoose(state.generals), _step3; !(_step3 = _iterator3()).done;) {
              var _catalog$stats$stamin;
              var _step3$value = _step3.value,
                code = _step3$value[0],
                general = _step3$value[1];
              if (general.status !== '부상') {
                continue;
              }
              var catalog = state.generalCatalog.get(code);
              var stamina = (_catalog$stats$stamin = catalog == null ? void 0 : catalog.stats.stamina) != null ? _catalog$stats$stamin : Math.max(1, general.hp);
              var gain = Recovery.injuryHpRecovery(stamina, rate);
              general.hp = Math.min(stamina, general.hp + gain);
              recovered += 1;
              if (general.hp >= stamina) {
                general.status = '대기';
                healed += 1;
              }
            }
            notes.push("injury recovery applied (" + recovered + " injured, " + healed + " healed)");
          } else {
            notes.push('injury recovery deferred');
          }
          if (!rules.settle.applyMorale && rules.settle.applyFood) ;else if (rules.settle.applyMorale) {
            notes.push('morale rules active');
          } else {
            notes.push('morale deferred');
          }
          this.refreshActionBudgets(state, balance);
          this.reaggregateFactionTotals(state);
          notes.push('action budgets refreshed');
          return {
            notes: notes,
            taxByFaction: taxByFaction,
            foodConsumedByCity: foodConsumedByCity
          };
        }

        /** Call at turn boundary — freeze actionsMax/Left from current governor politics. */;
        Economy.refreshActionBudgets = function refreshActionBudgets(state, balance) {
          for (var _iterator4 = _createForOfIteratorHelperLoose(state.cities.values()), _step4; !(_step4 = _iterator4()).done;) {
            var city = _step4.value;
            if (!city.factionId) {
              var _balance$domestic$bas;
              city.actionsMax = (_balance$domestic$bas = balance.domestic.baseActionsPerTurn) != null ? _balance$domestic$bas : 10;
              city.actionsLeft = city.actionsMax;
              continue;
            }
            var pol = null;
            if (city.governorCode != null) {
              var g = state.getGeneral(city.governorCode);
              if (g && g.factionId === city.factionId && g.cityCode === city.code) {
                var _state$generalCatalog, _state$generalCatalog2;
                pol = (_state$generalCatalog = (_state$generalCatalog2 = state.generalCatalog.get(city.governorCode)) == null ? void 0 : _state$generalCatalog2.stats.politics) != null ? _state$generalCatalog : 0;
              }
            }
            var max = domesticActionsMax(pol, balance);
            city.actionsMax = max;
            city.actionsLeft = max;
          }
        };
        Economy.reaggregateFactionTotals = function reaggregateFactionTotals(state) {
          for (var _iterator5 = _createForOfIteratorHelperLoose(state.factions.values()), _step5; !(_step5 = _iterator5()).done;) {
            var faction = _step5.value;
            var food = 0;
            var troops = 0;
            var gold = 0;
            for (var _iterator6 = _createForOfIteratorHelperLoose(faction.cities), _step6; !(_step6 = _iterator6()).done;) {
              var code = _step6.value;
              var city = state.getCity(code);
              if (!city || city.factionId !== faction.id) {
                continue;
              }
              food += city.food;
              troops += city.troops;
              gold += city.gold;
            }
            faction.food = food;
            faction.troopsTotal = troops;
            faction.gold = gold;
          }
        };
        return Economy;
      }());
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/EnvoyScore.ts", ['cc'], function (exports) {
  var cclegacy;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
    }],
    execute: function () {
      exports({
        envoyScore: envoyScore,
        persuadeRate: persuadeRate,
        poachRate: poachRate,
        previewEnvoyRate: previewEnvoyRate,
        recruitGoldCost: recruitGoldCost,
        recruitRate: recruitRate
      });
      cclegacy._RF.push({}, "58a90fHYR5EfLqRlPirY5Sh", "EnvoyScore", undefined);
      function clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
      }
      /**
       * Envoy score for recruit / persuade / poach (NOT domestic officerPower).
       * envoyScore = (0.50*charm + 0.25*intel + 0.25*politics) / 999
       * baseRate = clamp(envoyScore*K - (targetLoyalty/100)*L + mods, min, max)
       */
      function envoyScore(charm, intel, politics, balance) {
        var _balance$envoy;
        var e = (_balance$envoy = balance.envoy) != null ? _balance$envoy : defaultEnvoy();
        var div = e.scoreDivisor || 999;
        return (e.charmWeight * charm + e.intelWeight * intel + e.politicsWeight * politics) / div;
      }
      function recruitRate(score, targetLoyalty, balance, optionalMods) {
        var _balance$envoy2;
        if (optionalMods === void 0) {
          optionalMods = 0;
        }
        var e = (_balance$envoy2 = balance.envoy) != null ? _balance$envoy2 : defaultEnvoy();
        return clamp(score * e.K - targetLoyalty / 100 * e.L + optionalMods, e.rateMin, e.rateMax);
      }
      function persuadeRate(score, targetLoyalty, isLord, balance, optionalMods) {
        if (optionalMods === void 0) {
          optionalMods = 0;
        }
        if (isLord) {
          return 0;
        }
        return recruitRate(score, targetLoyalty, balance, optionalMods);
      }
      function poachRate(score, targetLoyalty, balance, optionalMods) {
        var _balance$envoy3;
        if (optionalMods === void 0) {
          optionalMods = 0;
        }
        var e = (_balance$envoy3 = balance.envoy) != null ? _balance$envoy3 : defaultEnvoy();
        if (targetLoyalty > e.poachLoyaltyMax) {
          return 0;
        }
        return clamp(score * e.K - targetLoyalty / 100 * e.L - e.poachGatePenalty + optionalMods, e.rateMin, e.rateMax);
      }
      function previewEnvoyRate(kind, charm, intel, politics, targetLoyalty, balance, opts) {
        var _opts$optionalMods;
        var score = envoyScore(charm, intel, politics, balance);
        var mods = (_opts$optionalMods = opts == null ? void 0 : opts.optionalMods) != null ? _opts$optionalMods : 0;
        if (kind === 'persuade') {
          return persuadeRate(score, targetLoyalty, !!(opts != null && opts.isLord), balance, mods);
        }
        if (kind === 'poach') {
          return poachRate(score, targetLoyalty, balance, mods);
        }
        return recruitRate(score, targetLoyalty, balance, mods);
      }
      function recruitGoldCost(targetCharm, targetForce, balance) {
        var _balance$envoy4;
        var e = (_balance$envoy4 = balance.envoy) != null ? _balance$envoy4 : defaultEnvoy();
        return Math.floor(e.recruitGoldBase + (targetCharm + targetForce) / e.recruitGoldStatDiv);
      }
      function defaultEnvoy() {
        return {
          charmWeight: 0.5,
          intelWeight: 0.25,
          politicsWeight: 0.25,
          scoreDivisor: 999,
          K: 1,
          L: 0.5,
          rateMin: 0,
          rateMax: 0.95,
          affinityWeight: 0,
          prestigeWeight: 0,
          moraleWeight: 0,
          fallenBonus: 0,
          poachLoyaltyMax: 70,
          poachGatePenalty: 0.15,
          failLoyaltyGain: 5,
          loyaltyMin: 0,
          loyaltyMax: 100,
          searchIntelWeight: 0.6,
          searchCharmWeight: 0.2,
          searchMoraleWeight: 0.2,
          searchMin: 0.05,
          searchMax: 0.95,
          searchGoldCost: 50,
          recruitGoldBase: 20,
          recruitGoldStatDiv: 20,
          oneRecruitPerFactionPerTurn: true
        };
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/EventBus.ts", ['cc'], function (exports) {
  var cclegacy;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
    }],
    execute: function () {
      cclegacy._RF.push({}, "11111ERERFBEYEREREREREB", "EventBus", undefined);
      /**
       * Lightweight game-wide event bus.
       * Missing listeners are ignored silently (implementation guide 1절).
       */
      var EventBus = exports('EventBus', /*#__PURE__*/function () {
        function EventBus() {}
        EventBus.on = function on(event, handler) {
          var set = this.handlers.get(event);
          if (!set) {
            set = new Set();
            this.handlers.set(event, set);
          }
          set.add(handler);
        };
        EventBus.off = function off(event, handler) {
          var set = this.handlers.get(event);
          if (!set) {
            return;
          }
          set["delete"](handler);
          if (set.size === 0) {
            this.handlers["delete"](event);
          }
        };
        EventBus.emit = function emit(event, payload) {
          var set = this.handlers.get(event);
          if (!set) {
            return;
          }
          for (var _i = 0, _Array$from = Array.from(set); _i < _Array$from.length; _i++) {
            var handler = _Array$from[_i];
            handler(payload);
          }
        }

        /** Test helper: clear all subscriptions. */;
        EventBus.clear = function clear() {
          this.handlers.clear();
        };
        return EventBus;
      }());

      /** Well-known event names. */
      EventBus.handlers = new Map();
      var GameEvents = exports('GameEvents', {
        WorldSelected: 'worldSelected',
        /** Load autosave and open Map (no new scenario). */
        ContinueAutosave: 'continueAutosave'
      });
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/Faction.ts", ['cc'], function () {
  var cclegacy;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
    }],
    execute: function () {
      cclegacy._RF.push({}, "bf05e7SUpxNKLo34ZmHMvfl", "Faction", undefined);
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/fieldMap.ts", ['cc'], function (exports) {
  var cclegacy;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
    }],
    execute: function () {
      cclegacy._RF.push({}, "3520bV1ge5MLrWNBUF33okB", "fieldMap", undefined);
      /**
       * Korean raw JSON field names → English code names.
       * Conversion must happen only in normalize (implementation guide 0.3).
       */
      var GeneralField = exports('GeneralField', {
        name: '이름',
        gender: '성별',
        code: '무장코드',
        age: '나이',
        nationality: '국적',
        source: '출처',
        continent: '대륙',
        race: '종족',
        job: '직업',
        group: '소속',
        force: '무력',
        intel: '지력',
        politics: '정치',
        charm: '매력',
        magic: '법술',
        science: '과학',
        stamina: '내공'
      });
      var CityField = exports('CityField', {
        code: '도시코드',
        name: '이름',
        region: '지역',
        country: '국가',
        population: '인구',
        grade: '등급',
        industry: '주산업',
        defense: '방어',
        commerce: '상업'
      });
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/GameBootstrap.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './CocosJsonReader.ts', './DataLoader.ts', './JsonRepository.ts', './UiStrings.ts', './PlayerHomeCity.ts', './ScenarioLoader.ts', './TurnEngine.ts', './SaveManager.ts', './GameSession.ts', './EventBus.ts', './WorldId.ts'], function (exports) {
  var _asyncToGenerator, _regeneratorRuntime, cclegacy, director, Director, installCocosJsonReader, DataLoader, loadJson, loadUiStrings, defaultPlayerFactionId, ScenarioLoader, TurnEngine, SaveManager, GameSession, EventBus, GameEvents, WorldId;
  return {
    setters: [function (module) {
      _asyncToGenerator = module.asyncToGenerator;
      _regeneratorRuntime = module.regeneratorRuntime;
    }, function (module) {
      cclegacy = module.cclegacy;
      director = module.director;
      Director = module.Director;
    }, function (module) {
      installCocosJsonReader = module.installCocosJsonReader;
    }, function (module) {
      DataLoader = module.DataLoader;
    }, function (module) {
      loadJson = module.loadJson;
    }, function (module) {
      loadUiStrings = module.loadUiStrings;
    }, function (module) {
      defaultPlayerFactionId = module.defaultPlayerFactionId;
    }, function (module) {
      ScenarioLoader = module.ScenarioLoader;
    }, function (module) {
      TurnEngine = module.TurnEngine;
    }, function (module) {
      SaveManager = module.SaveManager;
    }, function (module) {
      GameSession = module.GameSession;
    }, function (module) {
      EventBus = module.EventBus;
      GameEvents = module.GameEvents;
    }, function (module) {
      WorldId = module.WorldId;
    }],
    execute: function () {
      cclegacy._RF.push({}, "f3ad9M1yYxA05YU4YKGs6cW", "GameBootstrap", undefined);
      var PLAYABLE_WORLDS = new Set([WorldId.History, WorldId.Myth, WorldId.Fantasy]);

      /**
       * App entry wiring for Cocos.
       * WorldSelect mode-phase confirm → new scenario → Map (city+officer setup).
       * ContinueAutosave → load autosave → Map (no new seed).
       */
      var GameBootstrap = exports('GameBootstrap', /*#__PURE__*/function () {
        function GameBootstrap() {}
        GameBootstrap.resetOpenGuard = function resetOpenGuard() {
          this.openingMap = false;
        };
        GameBootstrap.start = /*#__PURE__*/function () {
          var _start = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee() {
            var _this = this;
            return _regeneratorRuntime().wrap(function _callee$(_context) {
              while (1) switch (_context.prev = _context.next) {
                case 0:
                  if (!this.started) {
                    _context.next = 2;
                    break;
                  }
                  return _context.abrupt("return");
                case 2:
                  this.started = true;
                  installCocosJsonReader();
                  _context.next = 6;
                  return SaveManager.createPersistent();
                case 6:
                  this.saveManager = _context.sent;
                  EventBus.on(GameEvents.WorldSelected, function (payload) {
                    void _this.onWorldSelected(payload);
                  });
                  EventBus.on(GameEvents.ContinueAutosave, function () {
                    void _this.onContinueAutosave();
                  });
                case 9:
                case "end":
                  return _context.stop();
              }
            }, _callee, this);
          }));
          function start() {
            return _start.apply(this, arguments);
          }
          return start;
        }();
        GameBootstrap.onWorldSelected = /*#__PURE__*/function () {
          var _onWorldSelected = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee2(world) {
            var index, scenarioPath, _this$saveManager, data, saves, loader, seed, loaded;
            return _regeneratorRuntime().wrap(function _callee2$(_context2) {
              while (1) switch (_context2.prev = _context2.next) {
                case 0:
                  if (!this.openingMap) {
                    _context2.next = 2;
                    break;
                  }
                  return _context2.abrupt("return");
                case 2:
                  if (PLAYABLE_WORLDS.has(world)) {
                    _context2.next = 5;
                    break;
                  }
                  console.warn('[GameBootstrap] reject non-playable world:', world);
                  return _context2.abrupt("return");
                case 5:
                  _context2.next = 7;
                  return loadJson('scenarios_index.json');
                case 7:
                  index = _context2.sent;
                  scenarioPath = index.defaultByWorld[String(world)];
                  if (scenarioPath) {
                    _context2.next = 12;
                    break;
                  }
                  console.warn('[GameBootstrap] no scenario for world:', world);
                  return _context2.abrupt("return");
                case 12:
                  this.openingMap = true;
                  _context2.prev = 13;
                  data = new DataLoader();
                  _context2.next = 17;
                  return data.loadAll();
                case 17:
                  if (!((_this$saveManager = this.saveManager) != null)) {
                    _context2.next = 21;
                    break;
                  }
                  _context2.t0 = _this$saveManager;
                  _context2.next = 24;
                  break;
                case 21:
                  _context2.next = 23;
                  return SaveManager.createPersistent();
                case 23:
                  _context2.t0 = _context2.sent;
                case 24:
                  saves = _context2.t0;
                  this.saveManager = saves;
                  _context2.next = 28;
                  return saves.ensureConfig();
                case 28:
                  // Fresh campaign: drop previous autosave so [로드]가 옛 세이브로 돌아가지 않음.
                  saves.clearAutosave();
                  loader = new ScenarioLoader();
                  seed = Date.now() % 2147483646 + 1;
                  _context2.next = 33;
                  return loader.load(scenarioPath, data, seed);
                case 33:
                  loaded = _context2.sent;
                  if (loaded.state) {
                    _context2.next = 38;
                    break;
                  }
                  console.error(loaded.errors.join('; '));
                  this.openingMap = false;
                  return _context2.abrupt("return");
                case 38:
                  _context2.next = 40;
                  return this.openMapWithState(loaded.state, saves, true);
                case 40:
                  _context2.next = 46;
                  break;
                case 42:
                  _context2.prev = 42;
                  _context2.t1 = _context2["catch"](13);
                  console.error('[GameBootstrap] onWorldSelected failed', _context2.t1);
                  this.openingMap = false;
                case 46:
                case "end":
                  return _context2.stop();
              }
            }, _callee2, this, [[13, 42]]);
          }));
          function onWorldSelected(_x) {
            return _onWorldSelected.apply(this, arguments);
          }
          return onWorldSelected;
        }();
        GameBootstrap.onContinueAutosave = /*#__PURE__*/function () {
          var _onContinueAutosave = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee3() {
            var _this$saveManager2, data, saves, generalCatalog, cityCatalog, loaded, _loaded$error;
            return _regeneratorRuntime().wrap(function _callee3$(_context3) {
              while (1) switch (_context3.prev = _context3.next) {
                case 0:
                  if (!this.openingMap) {
                    _context3.next = 2;
                    break;
                  }
                  return _context3.abrupt("return");
                case 2:
                  this.openingMap = true;
                  _context3.prev = 3;
                  data = new DataLoader();
                  _context3.next = 7;
                  return data.loadAll();
                case 7:
                  if (!((_this$saveManager2 = this.saveManager) != null)) {
                    _context3.next = 11;
                    break;
                  }
                  _context3.t0 = _this$saveManager2;
                  _context3.next = 14;
                  break;
                case 11:
                  _context3.next = 13;
                  return SaveManager.createPersistent();
                case 13:
                  _context3.t0 = _context3.sent;
                case 14:
                  saves = _context3.t0;
                  this.saveManager = saves;
                  _context3.next = 18;
                  return saves.ensureConfig();
                case 18:
                  generalCatalog = new Map(data.getAllGenerals().map(function (g) {
                    return [g.code, g];
                  }));
                  cityCatalog = new Map(data.getAllCities().map(function (c) {
                    return [c.code, c];
                  }));
                  loaded = saves.load(generalCatalog, cityCatalog);
                  if (loaded.state) {
                    _context3.next = 25;
                    break;
                  }
                  console.warn('[GameBootstrap] continue failed:', (_loaded$error = loaded.error) != null ? _loaded$error : 'no save');
                  this.openingMap = false;
                  return _context3.abrupt("return");
                case 25:
                  _context3.next = 27;
                  return this.openMapWithState(loaded.state, saves, false);
                case 27:
                  _context3.next = 33;
                  break;
                case 29:
                  _context3.prev = 29;
                  _context3.t1 = _context3["catch"](3);
                  console.error('[GameBootstrap] onContinueAutosave failed', _context3.t1);
                  this.openingMap = false;
                case 33:
                case "end":
                  return _context3.stop();
              }
            }, _callee3, this, [[3, 29]]);
          }));
          function onContinueAutosave() {
            return _onContinueAutosave.apply(this, arguments);
          }
          return onContinueAutosave;
        }();
        GameBootstrap.openMapWithState = /*#__PURE__*/function () {
          var _openMapWithState = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee4(state, saves, assignHome) {
            var _this2 = this;
            var strings, engine, session, playerFactionId;
            return _regeneratorRuntime().wrap(function _callee4$(_context4) {
              while (1) switch (_context4.prev = _context4.next) {
                case 0:
                  _context4.next = 2;
                  return loadUiStrings();
                case 2:
                  strings = _context4.sent;
                  engine = new TurnEngine();
                  engine.setSaveManager(saves);
                  session = new GameSession(state, engine, strings.generalList.unknown);
                  _context4.next = 8;
                  return session.init();
                case 8:
                  playerFactionId = defaultPlayerFactionId(state);
                  session.setPlayerFaction(playerFactionId);
                  if (assignHome) {
                    // City + officer pick on Map before play (지시서 §7). Garrison fill after confirm.
                    session.beginStartSetup();
                  }
                  this.session = session;
                  director.loadScene('Map', function (err) {
                    if (err) {
                      console.error(err);
                      _this2.openingMap = false;
                    }
                  });
                case 13:
                case "end":
                  return _context4.stop();
              }
            }, _callee4, this);
          }));
          function openMapWithState(_x2, _x3, _x4) {
            return _openMapWithState.apply(this, arguments);
          }
          return openMapWithState;
        }();
        return GameBootstrap;
      }());
      GameBootstrap.session = null;
      GameBootstrap.saveManager = null;
      GameBootstrap.started = false;
      /** Prevent duplicate Map opens from double-emitted events. */
      GameBootstrap.openingMap = false;
      director.once(Director.EVENT_AFTER_SCENE_LAUNCH, function () {
        void GameBootstrap.start();
      });
      var runningInEditor = typeof globalThis !== 'undefined' && Boolean(globalThis.CC_EDITOR);
      if (!runningInEditor) {
        void GameBootstrap.start();
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/GameSession.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './SeededRng.ts', './BalanceConfig.ts', './AIController.ts', './AdvisorPreview.ts', './Domestic.ts', './OfficerPick.ts', './GarrisonPlacement.ts', './PlayerHomeCity.ts', './Recruit.ts', './Search.ts', './CityPanelLogic.ts', './CommandPanelLogic.ts', './GeneralListLogic.ts', './MapConfig.ts', './MapLogic.ts'], function (exports) {
  var _extends, _createForOfIteratorHelperLoose, _asyncToGenerator, _regeneratorRuntime, cclegacy, SeededRng, getBalanceCached, loadBalance, AIController, previewCommand, Domestic, OfficerPick, GarrisonPlacement, assignPlayerSingleHomeCity, listPlayerHomeCandidates, assignPlayerHomeCity, Recruit, Search, CityPanelLogic, CommandPanelLogic, GeneralListLogic, loadMapUiConfig, MapLogic;
  return {
    setters: [function (module) {
      _extends = module.extends;
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
      _asyncToGenerator = module.asyncToGenerator;
      _regeneratorRuntime = module.regeneratorRuntime;
    }, function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      SeededRng = module.SeededRng;
    }, function (module) {
      getBalanceCached = module.getBalanceCached;
      loadBalance = module.loadBalance;
    }, function (module) {
      AIController = module.AIController;
    }, function (module) {
      previewCommand = module.previewCommand;
    }, function (module) {
      Domestic = module.Domestic;
    }, function (module) {
      OfficerPick = module.OfficerPick;
    }, function (module) {
      GarrisonPlacement = module.GarrisonPlacement;
    }, function (module) {
      assignPlayerSingleHomeCity = module.assignPlayerSingleHomeCity;
      listPlayerHomeCandidates = module.listPlayerHomeCandidates;
      assignPlayerHomeCity = module.assignPlayerHomeCity;
    }, function (module) {
      Recruit = module.Recruit;
    }, function (module) {
      Search = module.Search;
    }, function (module) {
      CityPanelLogic = module.CityPanelLogic;
    }, function (module) {
      CommandPanelLogic = module.CommandPanelLogic;
    }, function (module) {
      GeneralListLogic = module.GeneralListLogic;
    }, function (module) {
      loadMapUiConfig = module.loadMapUiConfig;
    }, function (module) {
      MapLogic = module.MapLogic;
    }],
    execute: function () {
      cclegacy._RF.push({}, "68a8ddYK/xAV7ovlp42TAVc", "GameSession", undefined);

      /**
       * UI-facing session controller. Delegates all rule execution to TurnEngine.
       */
      var GameSession = exports('GameSession', /*#__PURE__*/function () {
        function GameSession(state, turnEngine, unknownLabel) {
          this.selectedCity = null;
          this.playerFactionId = 'f01';
          this.mapLogic = null;
          this.cityPanel = new CityPanelLogic();
          this.generalList = null;
          this.commandPanel = null;
          this.config = null;
          this.filter = {
            world: null,
            origin: null,
            job: null
          };
          this.lastLog = null;
          this.ai = new AIController();
          this.aiEnabled = true;
          /** 등용+내응 shared once-per-faction-per-turn (UI immediate path). */
          this.recruitFactionsThisTurn = new Set();
          /** New-game setup: city pick → officer pick (max 20) before play. */
          this.setupPhase = 'done';
          this.setupCityCandidates = [];
          this.setupHomeCode = null;
          this.officerPickSelected = new Set();
          this.state = state;
          this.turnEngine = turnEngine;
          this.unknownLabel = unknownLabel;
        }
        var _proto = GameSession.prototype;
        _proto.init = /*#__PURE__*/function () {
          var _init = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee() {
            return _regeneratorRuntime().wrap(function _callee$(_context) {
              while (1) switch (_context.prev = _context.next) {
                case 0:
                  _context.next = 2;
                  return loadMapUiConfig();
                case 2:
                  this.config = _context.sent;
                  this.mapLogic = new MapLogic(this.config);
                  this.generalList = new GeneralListLogic(this.unknownLabel, this.config.statGaugeMax);
                  this.commandPanel = new CommandPanelLogic(this.config.commandTypes);
                  _context.next = 8;
                  return this.turnEngine.ensureRules();
                case 8:
                  _context.next = 10;
                  return this.ai.ensureConfig();
                case 10:
                case "end":
                  return _context.stop();
              }
            }, _callee, this);
          }));
          function init() {
            return _init.apply(this, arguments);
          }
          return init;
        }();
        _proto.setAiEnabled = function setAiEnabled(enabled) {
          this.aiEnabled = enabled;
        };
        _proto.getAI = function getAI() {
          return this.ai;
        };
        _proto.setSaveManager = function setSaveManager(manager) {
          this.turnEngine.setSaveManager(manager);
        };
        _proto.setPlayerFaction = function setPlayerFaction(factionId) {
          this.playerFactionId = typeof factionId === 'string' && factionId.length > 0 ? factionId : 'f01';
          this.turnEngine.setPlayerFactionId(this.playerFactionId);
        };
        _proto.getPlayerFaction = function getPlayerFaction() {
          // Guard against bad bundle/runtime assignments (must stay a string id).
          return typeof this.playerFactionId === 'string' && this.playerFactionId ? this.playerFactionId : 'f01';
        };
        _proto.getMapUiConfig = function getMapUiConfig() {
          return this.config;
        };
        _proto.getState = function getState() {
          return this.state;
        };
        _proto.getTurn = function getTurn() {
          return this.state.turn;
        };
        _proto.selectCity = function selectCity(cityCode) {
          this.selectedCity = cityCode;
        };
        _proto.getSelectedCity = function getSelectedCity() {
          return this.selectedCity;
        };
        _proto.cityMarkers = function cityMarkers() {
          return this.mapLogic.markers(this.state);
        };
        _proto.cityPanelView = function cityPanelView() {
          return this.cityPanel.build(this.state, this.selectedCity);
        };
        _proto.setFilter = function setFilter(partial) {
          this.filter = _extends({}, this.filter, partial);
        };
        _proto.getFilter = function getFilter() {
          return _extends({}, this.filter);
        };
        _proto.filteredGenerals = function filteredGenerals() {
          return this.generalList.list(this.state, this.filter);
        };
        _proto.filterOptions = function filterOptions() {
          return {
            origins: this.generalList.availableOrigins(this.state),
            jobs: this.generalList.availableJobs(this.state)
          };
        };
        _proto.addCommand = function addCommand(draft) {
          var _draft$factionId;
          var factionId = (_draft$factionId = draft.factionId) != null ? _draft$factionId : this.getPlayerFaction();
          // Domestic / city orders only on cities owned by the acting faction.
          if (draft.cityCode) {
            if (!this.isCityOwnedBy(draft.cityCode, factionId)) {
              return false;
            }
          }
          return this.commandPanel.add(_extends({}, draft, {
            factionId: factionId
          }));
        };
        _proto.clearCommands = function clearCommands() {
          this.commandPanel.clear();
        };
        _proto.plannedCommands = function plannedCommands() {
          return this.commandPanel.toCommands();
        }

        /** Planned domestic drafts for one city (duplicates kept). */;
        _proto.plannedDomesticForCity = function plannedDomesticForCity(cityCode) {
          var types = new Set(this.domesticCommandTypes());
          return this.plannedCommands().filter(function (c) {
            return c.cityCode === cityCode && types.has(c.type);
          });
        };
        _proto.commandTypes = function commandTypes() {
          var _this$config$commandT, _this$config;
          return (_this$config$commandT = (_this$config = this.config) == null ? void 0 : _this$config.commandTypes) != null ? _this$config$commandT : [];
        }

        /** Domestic menu types from ui_map / turn_rules (no 5-cap). */;
        _proto.domesticCommandTypes = function domesticCommandTypes() {
          var _this$config$domestic, _this$config2;
          return (_this$config$domestic = (_this$config2 = this.config) == null || (_this$config2 = _this$config2.domesticCommands) == null ? void 0 : _this$config2.slice()) != null ? _this$config$domestic : [];
        };
        _proto.domesticColor = function domesticColor(type) {
          var _this$config3;
          return (_this$config3 = this.config) == null || (_this$config3 = _this$config3.domesticColors) == null ? void 0 : _this$config3[type];
        };
        _proto.isCityOwnedByPlayer = function isCityOwnedByPlayer(cityCode) {
          if (!cityCode) {
            return false;
          }
          return this.isCityOwnedBy(cityCode, this.getPlayerFaction());
        };
        _proto.isSelectedCityOwnedByPlayer = function isSelectedCityOwnedByPlayer() {
          return this.isCityOwnedByPlayer(this.selectedCity);
        }

        /** First player-owned city code (runtime verify / smoke helpers). */;
        _proto.firstOwnedCityCode = function firstOwnedCityCode() {
          var id = this.getPlayerFaction();
          for (var _i = 0, _Array$from = Array.from(this.state.cities.values()); _i < _Array$from.length; _i++) {
            var city = _Array$from[_i];
            if (city.factionId === id) {
              return city.code;
            }
          }
          return null;
        }

        /** Player-owned city codes (after single-home start: usually length 1). */;
        _proto.playerOwnedCityCodes = function playerOwnedCityCodes() {
          var id = this.getPlayerFaction();
          return Array.from(this.state.cities.values()).filter(function (c) {
            return c.factionId === id;
          }).map(function (c) {
            return c.code;
          }).sort(function (a, b) {
            return a.localeCompare(b);
          });
        }

        /**
         * Fresh-game rule: human keeps exactly one random home city
         * (delegates to PlayerHomeCity; GameBootstrap also calls this on new games).
         */;
        _proto.assignRandomStartingCity = function assignRandomStartingCity(rngSeed) {
          var code = assignPlayerSingleHomeCity(this.state, this.getPlayerFaction(), rngSeed != null ? rngSeed : this.state.rngSeed);
          if (code) {
            this.selectedCity = code;
          }
          return code;
        };
        _proto.cityOfficers = function cityOfficers(cityCode) {
          if (!cityCode) {
            return [];
          }
          return this.cityPanel.build(this.state, cityCode).garrison;
        };
        _proto.cityActionBudget = function cityActionBudget(cityCode) {
          var _city$actionsLeft, _city$actionsMax;
          var city = cityCode ? this.state.getCity(cityCode) : null;
          return {
            left: (_city$actionsLeft = city == null ? void 0 : city.actionsLeft) != null ? _city$actionsLeft : 0,
            max: (_city$actionsMax = city == null ? void 0 : city.actionsMax) != null ? _city$actionsMax : 0
          };
        }

        /**
         * Immediate domestic/recruit/search (지시서 §10.3). Uses SeededRng for success rolls.
         * 등용 requires `target` (재야 무장 코드).
         */;
        _proto.applyDomesticNow = /*#__PURE__*/
        function () {
          var _applyDomesticNow = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee2(draft) {
            var _ref, _draft$cityCode, _getBalanceCached, _draft$generalCode;
            var factionId, cityCode, balance, cmd, city, rng;
            return _regeneratorRuntime().wrap(function _callee2$(_context2) {
              while (1) switch (_context2.prev = _context2.next) {
                case 0:
                  factionId = this.getPlayerFaction();
                  cityCode = (_ref = (_draft$cityCode = draft.cityCode) != null ? _draft$cityCode : this.selectedCity) != null ? _ref : undefined;
                  if (!(!cityCode || !this.isCityOwnedBy(cityCode, factionId))) {
                    _context2.next = 4;
                    break;
                  }
                  return _context2.abrupt("return", {
                    command: {
                      type: draft.type,
                      factionId: factionId,
                      cityCode: cityCode
                    },
                    ok: false,
                    message: 'city not owned'
                  });
                case 4:
                  if (!((_getBalanceCached = getBalanceCached()) != null)) {
                    _context2.next = 8;
                    break;
                  }
                  _context2.t0 = _getBalanceCached;
                  _context2.next = 11;
                  break;
                case 8:
                  _context2.next = 10;
                  return loadBalance();
                case 10:
                  _context2.t0 = _context2.sent;
                case 11:
                  balance = _context2.t0;
                  cmd = {
                    type: draft.type,
                    factionId: factionId,
                    generalCode: draft.generalCode,
                    cityCode: cityCode,
                    target: draft.target,
                    targetCityCode: draft.targetCityCode,
                    amountGold: draft.amountGold,
                    amountFood: draft.amountFood,
                    amountTroops: draft.amountTroops
                  };
                  city = this.state.getCity(cityCode);
                  rng = new SeededRng(this.state.rngSeed + this.state.turn * 997 + cityCode.length * 13 + ((_draft$generalCode = draft.generalCode) != null ? _draft$generalCode : 0) * 17 + (city.actionsLeft + 1) * 31 >>> 0);
                  if (!(draft.type === '등용')) {
                    _context2.next = 17;
                    break;
                  }
                  return _context2.abrupt("return", Recruit.apply(this.state, cmd, balance, rng, this.recruitFactionsThisTurn));
                case 17:
                  if (!(draft.type === '탐색')) {
                    _context2.next = 19;
                    break;
                  }
                  return _context2.abrupt("return", Search.apply(this.state, cmd, balance, rng));
                case 19:
                  if (!(draft.type === '내응')) {
                    _context2.next = 21;
                    break;
                  }
                  return _context2.abrupt("return", Search.applyPoach(this.state, cmd, balance, rng, this.recruitFactionsThisTurn));
                case 21:
                  return _context2.abrupt("return", Domestic.apply(this.state, cmd, balance, rng));
                case 22:
                case "end":
                  return _context2.stop();
              }
            }, _callee2, this);
          }));
          function applyDomesticNow(_x) {
            return _applyDomesticNow.apply(this, arguments);
          }
          return applyDomesticNow;
        }();
        _proto.isCityOwnedBy = function isCityOwnedBy(cityCode, factionId) {
          var _city$factionId;
          var city = this.state.getCity(cityCode);
          var owner = (_city$factionId = city == null ? void 0 : city.factionId) != null ? _city$factionId : null;
          return !!city && !!owner && owner === factionId;
        }

        /** End turn: AI plans + player commands → TurnEngine. */;
        _proto.endTurn = /*#__PURE__*/
        function () {
          var _endTurn = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee3(aiPlans) {
            var _extends2;
            var playerId, computedAi, plans;
            return _regeneratorRuntime().wrap(function _callee3$(_context3) {
              while (1) switch (_context3.prev = _context3.next) {
                case 0:
                  playerId = this.getPlayerFaction();
                  computedAi = aiPlans != null ? aiPlans : this.aiEnabled ? this.ai.planAll(this.state, playerId) : {};
                  plans = _extends({}, computedAi, (_extends2 = {}, _extends2[playerId] = this.commandPanel.toCommands(), _extends2));
                  _context3.next = 5;
                  return this.turnEngine.runTurn(this.state, plans);
                case 5:
                  this.lastLog = _context3.sent;
                  this.commandPanel.clear();
                  this.recruitFactionsThisTurn.clear();
                  return _context3.abrupt("return", this.lastLog);
                case 9:
                case "end":
                  return _context3.stop();
              }
            }, _callee3, this);
          }));
          function endTurn(_x2) {
            return _endTurn.apply(this, arguments);
          }
          return endTurn;
        }();
        _proto.getLastLog = function getLastLog() {
          return this.lastLog;
        };
        _proto.previewDomestic = /*#__PURE__*/function () {
          var _previewDomestic = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee4(draft) {
            var _getBalanceCached2, _ref2, _draft$cityCode2;
            var balance, cityCode;
            return _regeneratorRuntime().wrap(function _callee4$(_context4) {
              while (1) switch (_context4.prev = _context4.next) {
                case 0:
                  if (!((_getBalanceCached2 = getBalanceCached()) != null)) {
                    _context4.next = 4;
                    break;
                  }
                  _context4.t0 = _getBalanceCached2;
                  _context4.next = 7;
                  break;
                case 4:
                  _context4.next = 6;
                  return loadBalance();
                case 6:
                  _context4.t0 = _context4.sent;
                case 7:
                  balance = _context4.t0;
                  cityCode = (_ref2 = (_draft$cityCode2 = draft.cityCode) != null ? _draft$cityCode2 : this.selectedCity) != null ? _ref2 : '';
                  return _context4.abrupt("return", previewCommand(this.state, balance, {
                    type: draft.type,
                    factionId: this.getPlayerFaction(),
                    cityCode: cityCode,
                    generalCode: draft.generalCode,
                    target: draft.target
                  }));
                case 10:
                case "end":
                  return _context4.stop();
              }
            }, _callee4, this);
          }));
          function previewDomestic(_x3) {
            return _previewDomestic.apply(this, arguments);
          }
          return previewDomestic;
        }();
        _proto.advisorLabel = function advisorLabel() {
          var _this$state$generalCa, _this$state$generalCa2, _this$state$generalCa3;
          var f = this.state.getFaction(this.getPlayerFaction());
          if (!(f != null && f.advisorCode)) {
            return '모사: (없음)';
          }
          var name = (_this$state$generalCa = (_this$state$generalCa2 = this.state.generalCatalog.get(f.advisorCode)) == null ? void 0 : _this$state$generalCa2.name) != null ? _this$state$generalCa : String(f.advisorCode);
          var intel = (_this$state$generalCa3 = this.state.generalCatalog.get(f.advisorCode)) == null ? void 0 : _this$state$generalCa3.stats.intel;
          return intel != null ? "\uBAA8\uC0AC: " + name + " (\uC9C0\uB825 " + intel + ")" : "\uBAA8\uC0AC: " + name;
        };
        _proto.governorLabel = function governorLabel(cityCode) {
          var _this$state$generalCa4, _this$state$generalCa5;
          if (!cityCode) {
            return '성주: (없음)';
          }
          var city = this.state.getCity(cityCode);
          if (!(city != null && city.governorCode)) {
            return '성주: (없음)';
          }
          var name = (_this$state$generalCa4 = (_this$state$generalCa5 = this.state.generalCatalog.get(city.governorCode)) == null ? void 0 : _this$state$generalCa5.name) != null ? _this$state$generalCa4 : String(city.governorCode);
          return "\uC131\uC8FC: " + name;
        }

        /**
         * New campaign: snapshot home candidates (before vacate), start city-pick phase.
         * Call before Map play; do not random-assign home yet.
         */;
        _proto.beginStartSetup = function beginStartSetup() {
          this.setupCityCandidates = listPlayerHomeCandidates(this.state, this.getPlayerFaction());
          this.setupHomeCode = null;
          this.setupPhase = 'city';
          var faction = this.state.getFaction(this.getPlayerFaction());
          this.officerPickSelected = new Set();
          if (faction) {
            this.officerPickSelected.add(faction.leaderCode);
          }
        }

        /** @deprecated use beginStartSetup */;
        _proto.beginOfficerPick = function beginOfficerPick() {
          this.beginStartSetup();
          if (this.setupCityCandidates.length === 1) {
            this.confirmSetupCity(this.setupCityCandidates[0]);
          }
        };
        _proto.playerLordCode = function playerLordCode() {
          var _this$state$getFactio, _this$state$getFactio2;
          return (_this$state$getFactio = (_this$state$getFactio2 = this.state.getFaction(this.getPlayerFaction())) == null ? void 0 : _this$state$getFactio2.leaderCode) != null ? _this$state$getFactio : null;
        };
        _proto.isStartSetupPending = function isStartSetupPending() {
          return this.setupPhase === 'city' || this.setupPhase === 'officers';
        }

        /** @deprecated */;
        _proto.isOfficerPickPending = function isOfficerPickPending() {
          return this.isStartSetupPending();
        };
        _proto.startSetupPhase = function startSetupPhase() {
          return this.setupPhase;
        };
        _proto.setupHomeCandidates = function setupHomeCandidates() {
          var _this = this;
          return this.setupCityCandidates.map(function (code) {
            var _catalog$name, _ref3, _runtime$population, _runtime$garrison$len;
            var runtime = _this.state.getCity(code);
            var catalog = _this.state.cityCatalog.get(code);
            return {
              code: code,
              name: (_catalog$name = catalog == null ? void 0 : catalog.name) != null ? _catalog$name : code,
              population: (_ref3 = (_runtime$population = runtime == null ? void 0 : runtime.population) != null ? _runtime$population : catalog == null ? void 0 : catalog.population) != null ? _ref3 : 0,
              garrisonCount: (_runtime$garrison$len = runtime == null ? void 0 : runtime.garrison.length) != null ? _runtime$garrison$len : 0
            };
          });
        };
        _proto.setupSelectedHome = function setupSelectedHome() {
          return this.setupHomeCode;
        }

        /** Step 1 → 2: lock home city, vacate other player cities. */;
        _proto.confirmSetupCity = function confirmSetupCity(homeCode) {
          if (this.setupPhase !== 'city') {
            return false;
          }
          var applied = assignPlayerHomeCity(this.state, this.getPlayerFaction(), homeCode);
          if (!applied) {
            return false;
          }
          this.setupHomeCode = applied;
          this.selectedCity = applied;
          this.setupPhase = 'officers';
          var faction = this.state.getFaction(this.getPlayerFaction());
          this.officerPickSelected = new Set();
          if (faction) {
            this.officerPickSelected.add(faction.leaderCode);
          }
          return true;
        };
        _proto.officerPickCandidates = function officerPickCandidates() {
          var factionId = this.getPlayerFaction();
          var out = [];
          for (var _iterator = _createForOfIteratorHelperLoose(this.state.generals.values()), _step; !(_step = _iterator()).done;) {
            var g = _step.value;
            if (g.factionId === factionId && g.status === '대기') {
              var cat = this.state.generalCatalog.get(g.code);
              if (cat) {
                out.push(cat);
              }
            } else if (g.factionId === null && (g.status === '재야' || g.status === '대기') && !g.hidden) {
              var _cat = this.state.generalCatalog.get(g.code);
              if (_cat) {
                out.push(_cat);
              }
            }
          }
          return out;
        };
        _proto.officerPickSelection = function officerPickSelection() {
          return new Set(this.officerPickSelected);
        };
        _proto.toggleOfficerPick = function toggleOfficerPick(code) {
          var faction = this.state.getFaction(this.getPlayerFaction());
          if (faction && code === faction.leaderCode) {
            return;
          }
          if (this.officerPickSelected.has(code)) {
            this.officerPickSelected["delete"](code);
            return;
          }
          var balance = getBalanceCached();
          var max = OfficerPick.maxSelect(balance != null ? balance : {
            officerPick: {
              maxSelect: 20
            }
          });
          if (this.officerPickSelected.size >= max) {
            return;
          }
          this.officerPickSelected.add(code);
        }

        /**
         * Step 2 confirm: place officers (≤12 home, rest reserve) + garrison fill AI cities.
         */;
        _proto.commitStartSetup = /*#__PURE__*/
        function () {
          var _commitStartSetup = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee5(selected) {
            var _getBalanceCached3,
              _ref4,
              _this$setupHomeCode,
              _this2 = this,
              _balance$officerPick$,
              _balance$officerPick;
            var balance, faction, home, codes, city, _loop, _i2, _arr, cap, placed, _loop2, _ret, _iterator2, _step2, _balance$placement$se, _balance$placement, rng;
            return _regeneratorRuntime().wrap(function _callee5$(_context7) {
              while (1) switch (_context7.prev = _context7.next) {
                case 0:
                  if (!(this.setupPhase === 'city')) {
                    _context7.next = 2;
                    break;
                  }
                  return _context7.abrupt("return");
                case 2:
                  if (!((_getBalanceCached3 = getBalanceCached()) != null)) {
                    _context7.next = 6;
                    break;
                  }
                  _context7.t0 = _getBalanceCached3;
                  _context7.next = 9;
                  break;
                case 6:
                  _context7.next = 8;
                  return loadBalance();
                case 8:
                  _context7.t0 = _context7.sent;
                case 9:
                  balance = _context7.t0;
                  faction = this.state.getFaction(this.getPlayerFaction());
                  home = (_ref4 = (_this$setupHomeCode = this.setupHomeCode) != null ? _this$setupHomeCode : this.selectedCity) != null ? _ref4 : this.firstOwnedCityCode();
                  if (!(!faction || !home)) {
                    _context7.next = 15;
                    break;
                  }
                  this.setupPhase = 'done';
                  return _context7.abrupt("return");
                case 15:
                  codes = OfficerPick.clampSelection(selected != null ? selected : [].concat(this.officerPickSelected), faction.leaderCode, balance);
                  city = this.state.getCity(home);
                  if (city) {
                    _context7.next = 20;
                    break;
                  }
                  this.setupPhase = 'done';
                  return _context7.abrupt("return");
                case 20:
                  _loop = /*#__PURE__*/_regeneratorRuntime().mark(function _loop() {
                    var code, g;
                    return _regeneratorRuntime().wrap(function _loop$(_context5) {
                      while (1) switch (_context5.prev = _context5.next) {
                        case 0:
                          code = _arr[_i2];
                          if (!codes.includes(code)) {
                            _context5.next = 3;
                            break;
                          }
                          return _context5.abrupt("return", 1);
                        case 3:
                          g = _this2.state.getGeneral(code);
                          if (g && g.factionId === faction.id && code !== faction.leaderCode) {
                            g.factionId = null;
                            g.cityCode = null;
                            g.status = '재야';
                            city.garrison = city.garrison.filter(function (c) {
                              return c !== code;
                            });
                          }
                        case 5:
                        case "end":
                          return _context5.stop();
                      }
                    }, _loop);
                  });
                  _i2 = 0, _arr = [].concat(city.garrison);
                case 22:
                  if (!(_i2 < _arr.length)) {
                    _context7.next = 29;
                    break;
                  }
                  return _context7.delegateYield(_loop(), "t1", 24);
                case 24:
                  if (!_context7.t1) {
                    _context7.next = 26;
                    break;
                  }
                  return _context7.abrupt("continue", 26);
                case 26:
                  _i2++;
                  _context7.next = 22;
                  break;
                case 29:
                  cap = (_balance$officerPick$ = (_balance$officerPick = balance.officerPick) == null ? void 0 : _balance$officerPick.homeGarrisonCap) != null ? _balance$officerPick$ : 12;
                  placed = 0;
                  _loop2 = /*#__PURE__*/_regeneratorRuntime().mark(function _loop2() {
                    var code, g, prev;
                    return _regeneratorRuntime().wrap(function _loop2$(_context6) {
                      while (1) switch (_context6.prev = _context6.next) {
                        case 0:
                          code = _step2.value;
                          g = _this2.state.getGeneral(code);
                          if (g) {
                            _context6.next = 4;
                            break;
                          }
                          return _context6.abrupt("return", 0);
                        case 4:
                          if (!(g.factionId && g.factionId !== faction.id)) {
                            _context6.next = 6;
                            break;
                          }
                          return _context6.abrupt("return", 0);
                        case 6:
                          if (g.cityCode && g.cityCode !== home) {
                            prev = _this2.state.getCity(g.cityCode);
                            if (prev) {
                              prev.garrison = prev.garrison.filter(function (c) {
                                return c !== code;
                              });
                            }
                          }
                          g.factionId = faction.id;
                          g.loyalty = balance.gameState.initialLoyalty;
                          g.hidden = false;
                          g.status = '대기';
                          if (placed < cap) {
                            g.cityCode = home;
                            if (!city.garrison.includes(code)) {
                              city.garrison.push(code);
                            }
                            placed += 1;
                          } else {
                            // Reserve: affiliated, no city
                            g.cityCode = null;
                            city.garrison = city.garrison.filter(function (c) {
                              return c !== code;
                            });
                          }
                        case 12:
                        case "end":
                          return _context6.stop();
                      }
                    }, _loop2);
                  });
                  _iterator2 = _createForOfIteratorHelperLoose(codes);
                case 33:
                  if ((_step2 = _iterator2()).done) {
                    _context7.next = 40;
                    break;
                  }
                  return _context7.delegateYield(_loop2(), "t2", 35);
                case 35:
                  _ret = _context7.t2;
                  if (!(_ret === 0)) {
                    _context7.next = 38;
                    break;
                  }
                  return _context7.abrupt("continue", 38);
                case 38:
                  _context7.next = 33;
                  break;
                case 40:
                  try {
                    rng = new SeededRng(this.state.rngSeed ^ ((_balance$placement$se = (_balance$placement = balance.placement) == null ? void 0 : _balance$placement.seedXor) != null ? _balance$placement$se : 0));
                    GarrisonPlacement.fillOwnedCities(this.state, balance, rng);
                  } catch (_unused) {
                    // placement optional
                  }
                  this.selectedCity = home;
                  this.setupPhase = 'done';
                case 43:
                case "end":
                  return _context7.stop();
              }
            }, _callee5, this);
          }));
          function commitStartSetup(_x4) {
            return _commitStartSetup.apply(this, arguments);
          }
          return commitStartSetup;
        }() /** @deprecated */;
        _proto.commitOfficerPick = /*#__PURE__*/
        function () {
          var _commitOfficerPick = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee6(selected) {
            return _regeneratorRuntime().wrap(function _callee6$(_context8) {
              while (1) switch (_context8.prev = _context8.next) {
                case 0:
                  _context8.next = 2;
                  return this.commitStartSetup(selected);
                case 2:
                case "end":
                  return _context8.stop();
              }
            }, _callee6, this);
          }));
          function commitOfficerPick(_x5) {
            return _commitOfficerPick.apply(this, arguments);
          }
          return commitOfficerPick;
        }() /** Random home + officer phase skip (lord only) + fill. */;
        _proto.skipStartSetup = /*#__PURE__*/
        function () {
          var _skipStartSetup = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee7() {
            return _regeneratorRuntime().wrap(function _callee7$(_context9) {
              while (1) switch (_context9.prev = _context9.next) {
                case 0:
                  if (this.setupPhase === 'city') {
                    assignPlayerSingleHomeCity(this.state, this.getPlayerFaction(), this.state.rngSeed);
                    this.setupHomeCode = this.firstOwnedCityCode();
                    this.selectedCity = this.setupHomeCode;
                  }
                  this.setupPhase = 'officers';
                  _context9.next = 4;
                  return this.commitStartSetup([].concat(this.officerPickSelected));
                case 4:
                case "end":
                  return _context9.stop();
              }
            }, _callee7, this);
          }));
          function skipStartSetup() {
            return _skipStartSetup.apply(this, arguments);
          }
          return skipStartSetup;
        }();
        _proto.skipOfficerPick = function skipOfficerPick() {
          void this.skipStartSetup();
        };
        return GameSession;
      }());
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/GameState.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './WorldId.ts'], function (exports) {
  var _createForOfIteratorHelperLoose, cclegacy, WorldId;
  return {
    setters: [function (module) {
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
    }, function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      WorldId = module.WorldId;
    }],
    execute: function () {
      exports('asGeneralStatus', asGeneralStatus);
      cclegacy._RF.push({}, "e8858qCr2xMopwHmeztXBWM", "GameState", undefined);
      var GameState = exports('GameState', /*#__PURE__*/function () {
        function GameState() {
          this.turn = 1;
          this.world = WorldId.History;
          this.scenarioId = '';
          this.factions = new Map();
          this.cities = new Map();
          this.generals = new Map();
          /** Static catalog refs used by engines (not mutated by turn rules). */
          this.generalCatalog = new Map();
          this.cityCatalog = new Map();
          this.rngSeed = 0;
        }
        var _proto = GameState.prototype;
        _proto.getFaction = function getFaction(id) {
          var _this$factions$get;
          return (_this$factions$get = this.factions.get(id)) != null ? _this$factions$get : null;
        };
        _proto.getCity = function getCity(code) {
          var _this$cities$get;
          return (_this$cities$get = this.cities.get(code)) != null ? _this$cities$get : null;
        };
        _proto.getGeneral = function getGeneral(code) {
          var _this$generals$get;
          return (_this$generals$get = this.generals.get(code)) != null ? _this$generals$get : null;
        }

        /** Detect duplicate garrison placements. */;
        _proto.findDuplicateGeneralPlacements = function findDuplicateGeneralPlacements() {
          var seen = new Map();
          var dupes = [];
          for (var _iterator = _createForOfIteratorHelperLoose(this.cities.values()), _step; !(_step = _iterator()).done;) {
            var city = _step.value;
            for (var _iterator2 = _createForOfIteratorHelperLoose(city.garrison), _step2; !(_step2 = _iterator2()).done;) {
              var code = _step2.value;
              if (seen.has(code)) {
                dupes.push(code);
              } else {
                seen.set(code, city.code);
              }
            }
          }
          return dupes;
        };
        _proto.snapshotKey = function snapshotKey() {
          var factionPart = [].concat(this.factions.entries()).sort(function (a, b) {
            return a[0].localeCompare(b[0]);
          }).map(function (_ref) {
            var id = _ref[0],
              f = _ref[1];
            return id + ":" + f.gold + ":" + f.food + ":" + f.troopsTotal + ":" + f.cities.join(',');
          }).join('|');
          var cityPart = [].concat(this.cities.entries()).sort(function (a, b) {
            return a[0].localeCompare(b[0]);
          }).map(function (_ref2) {
            var code = _ref2[0],
              c = _ref2[1];
            return code + ":" + c.factionId + ":" + c.troops + ":" + c.food + ":" + c.garrison.join(',');
          }).join('|');
          var generalPart = [].concat(this.generals.entries()).sort(function (a, b) {
            return a[0] - b[0];
          }).map(function (_ref3) {
            var code = _ref3[0],
              g = _ref3[1];
            return code + ":" + g.factionId + ":" + g.cityCode + ":" + g.loyalty + ":" + g.hp + ":" + g.status;
          }).join('|');
          return this.turn + ";" + this.rngSeed + ";" + factionPart + ";" + cityPart + ";" + generalPart;
        };
        return GameState;
      }());
      function asGeneralStatus(value, defaults) {
        if (defaults.generalStatuses.includes(value)) {
          return value;
        }
        return defaults.defaultGeneralStatus;
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/GarrisonPlacement.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './SeededRng.ts'], function (exports) {
  var _createForOfIteratorHelperLoose, cclegacy, SeededRng;
  return {
    setters: [function (module) {
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
    }, function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      SeededRng = module.SeededRng;
    }],
    execute: function () {
      cclegacy._RF.push({}, "e5de4/F3NlJz77i1a0xuzN1", "GarrisonPlacement", undefined);
      /**
       * Fill owned cities to garrisonMin–garrisonMax from free pool (재야).
       * scope=owned_start_cities; deterministic via SeededRng.
       */
      var GarrisonPlacement = exports('GarrisonPlacement', /*#__PURE__*/function () {
        function GarrisonPlacement() {}
        GarrisonPlacement.fillOwnedCities = function fillOwnedCities(state, balance, rng) {
          var _balance$placement$mi, _balance$placement, _balance$placement$ma, _balance$placement2, _balance$placement$se, _balance$placement3;
          var min = (_balance$placement$mi = (_balance$placement = balance.placement) == null ? void 0 : _balance$placement.min) != null ? _balance$placement$mi : 3;
          var max = (_balance$placement$ma = (_balance$placement2 = balance.placement) == null ? void 0 : _balance$placement2.max) != null ? _balance$placement$ma : 12;
          var xor = (_balance$placement$se = (_balance$placement3 = balance.placement) == null ? void 0 : _balance$placement3.seedXor) != null ? _balance$placement$se : 0xC1A7B340;
          var moved = 0;
          var free = [].concat(state.generals.values()).filter(function (g) {
            return g.factionId === null && (g.status === '재야' || g.status === '대기') && !g.hidden;
          });
          var owned = [].concat(state.cities.values()).filter(function (c) {
            return c.factionId != null;
          });
          // Stable order by city code
          owned.sort(function (a, b) {
            return a.code.localeCompare(b.code);
          });
          for (var _iterator = _createForOfIteratorHelperLoose(owned), _step; !(_step = _iterator()).done;) {
            var city = _step.value;
            var cityRng = new SeededRng((hashCode(city.code) ^ xor ^ state.rngSeed) >>> 0);
            var target = cityRng.nextInt(min, max);
            while (city.garrison.length < target && free.length > 0) {
              var idx = rng.nextInt(0, free.length - 1);
              var pick = free.splice(idx, 1)[0];
              pick.factionId = city.factionId;
              pick.cityCode = city.code;
              pick.status = '대기';
              pick.loyalty = balance.gameState.initialLoyalty;
              city.garrison.push(pick.code);
              moved += 1;
            }
          }
          return moved;
        };
        return GarrisonPlacement;
      }());
      function hashCode(s) {
        var h = 2166136261;
        for (var i = 0; i < s.length; i += 1) {
          h ^= s.charCodeAt(i);
          h = Math.imul(h, 16777619);
        }
        return h >>> 0;
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/GeneralList.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc'], function (exports) {
  var _applyDecoratedDescriptor, _inheritsLoose, _initializerDefineProperty, _assertThisInitialized, cclegacy, _decorator, Label, Component;
  return {
    setters: [function (module) {
      _applyDecoratedDescriptor = module.applyDecoratedDescriptor;
      _inheritsLoose = module.inheritsLoose;
      _initializerDefineProperty = module.initializerDefineProperty;
      _assertThisInitialized = module.assertThisInitialized;
    }, function (module) {
      cclegacy = module.cclegacy;
      _decorator = module._decorator;
      Label = module.Label;
      Component = module.Component;
    }],
    execute: function () {
      var _dec, _dec2, _class, _class2, _descriptor;
      cclegacy._RF.push({}, "08232cyE4NCTJSBEVLqKN90", "GeneralList", undefined);
      var ccclass = _decorator.ccclass,
        property = _decorator.property;

      /** Cocos list preview (text). Filtering happens in GeneralListLogic. */
      var GeneralList = exports('GeneralList', (_dec = ccclass('GeneralList'), _dec2 = property(Label), _dec(_class = (_class2 = /*#__PURE__*/function (_Component) {
        _inheritsLoose(GeneralList, _Component);
        function GeneralList() {
          var _this;
          for (var _len = arguments.length, args = new Array(_len), _key = 0; _key < _len; _key++) {
            args[_key] = arguments[_key];
          }
          _this = _Component.call.apply(_Component, [this].concat(args)) || this;
          _initializerDefineProperty(_this, "listLabel", _descriptor, _assertThisInitialized(_this));
          _this.session = null;
          _this.maxRows = 20;
          return _this;
        }
        var _proto = GeneralList.prototype;
        _proto.bindSession = function bindSession(session, maxRows) {
          if (maxRows === void 0) {
            maxRows = 20;
          }
          this.session = session;
          this.maxRows = maxRows;
          this.refresh();
        };
        _proto.refresh = function refresh() {
          if (!this.session || !this.listLabel) {
            return;
          }
          var rows = this.session.filteredGenerals().slice(0, this.maxRows);
          this.listLabel.string = rows.map(function (r) {
            return r.code + " " + r.name + " [" + r.origin + "/" + r.job + "] \uBB34\uB825" + r.stats.force + " \uC9C0\uB825" + r.stats.intel;
          }).join('\n');
        };
        return GeneralList;
      }(Component), _descriptor = _applyDecoratedDescriptor(_class2.prototype, "listLabel", [_dec2], {
        configurable: true,
        enumerable: true,
        writable: true,
        initializer: function initializer() {
          return null;
        }
      }), _class2)) || _class));
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/GeneralListLogic.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc'], function (exports) {
  var _createForOfIteratorHelperLoose, cclegacy;
  return {
    setters: [function (module) {
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
    }, function (module) {
      cclegacy = module.cclegacy;
    }],
    execute: function () {
      cclegacy._RF.push({}, "c174aztSchGWKO0dTsh6qbv", "GeneralListLogic", undefined);
      /**
       * Filters generals for display. Unknown origin/job use the provided unknownLabel
       * (from ui_strings / balance defaults) — no rule calculation.
       */
      var GeneralListLogic = exports('GeneralListLogic', /*#__PURE__*/function () {
        function GeneralListLogic(unknownLabel, gaugeMax) {
          this.unknownLabel = unknownLabel;
          this.gaugeMax = gaugeMax;
        }
        var _proto = GeneralListLogic.prototype;
        _proto.list = function list(state, filter) {
          var rows = [];
          for (var _iterator = _createForOfIteratorHelperLoose(state.generalCatalog), _step; !(_step = _iterator()).done;) {
            var _runtime$factionId, _runtime$cityCode, _runtime$status, _runtime$loyalty;
            var _step$value = _step.value,
              code = _step$value[0],
              cat = _step$value[1];
            var runtime = state.getGeneral(code);
            var origin = cat.origin && cat.origin.length > 0 ? cat.origin : this.unknownLabel;
            var job = cat.job && cat.job.length > 0 ? cat.job : this.unknownLabel;
            if (filter.world !== null && cat.world !== filter.world) {
              continue;
            }
            if (filter.origin !== null && origin !== filter.origin) {
              continue;
            }
            if (filter.job !== null && job !== filter.job) {
              continue;
            }
            rows.push({
              code: code,
              name: cat.name,
              world: cat.world,
              origin: origin,
              job: job,
              factionId: (_runtime$factionId = runtime == null ? void 0 : runtime.factionId) != null ? _runtime$factionId : null,
              cityCode: (_runtime$cityCode = runtime == null ? void 0 : runtime.cityCode) != null ? _runtime$cityCode : null,
              status: (_runtime$status = runtime == null ? void 0 : runtime.status) != null ? _runtime$status : '',
              loyalty: (_runtime$loyalty = runtime == null ? void 0 : runtime.loyalty) != null ? _runtime$loyalty : 0,
              stats: cat.stats,
              gauges: {
                force: this.toGauge(cat.stats.force),
                intel: this.toGauge(cat.stats.intel),
                politics: this.toGauge(cat.stats.politics),
                charm: this.toGauge(cat.stats.charm),
                magic: this.toGauge(cat.stats.magic),
                science: this.toGauge(cat.stats.science),
                stamina: this.toGauge(cat.stats.stamina)
              }
            });
          }
          return rows.sort(function (a, b) {
            return a.code - b.code;
          });
        };
        _proto.availableOrigins = function availableOrigins(state) {
          var set = new Set();
          for (var _iterator2 = _createForOfIteratorHelperLoose(state.generalCatalog.values()), _step2; !(_step2 = _iterator2()).done;) {
            var g = _step2.value;
            set.add(g.origin && g.origin.length > 0 ? g.origin : this.unknownLabel);
          }
          return [].concat(set).sort();
        };
        _proto.availableJobs = function availableJobs(state) {
          var set = new Set();
          for (var _iterator3 = _createForOfIteratorHelperLoose(state.generalCatalog.values()), _step3; !(_step3 = _iterator3()).done;) {
            var g = _step3.value;
            set.add(g.job && g.job.length > 0 ? g.job : this.unknownLabel);
          }
          return [].concat(set).sort();
        };
        _proto.toGauge = function toGauge(value) {
          if (this.gaugeMax <= 0) {
            return 0;
          }
          return Math.max(0, Math.min(1, value / this.gaugeMax));
        };
        return GeneralListLogic;
      }());
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/GeneralState.ts", ['cc'], function () {
  var cclegacy;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
    }],
    execute: function () {
      cclegacy._RF.push({}, "40d1a2gmnNFwZ3+HrtTsgfy", "GeneralState", undefined);
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/HexCornerOrnaments.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './HexGrid.ts', './WorldHexGeom.ts'], function (exports) {
  var _createForOfIteratorHelperLoose, cclegacy, externalClusterEdges, hexToPixel, hexCornerOffsets;
  return {
    setters: [function (module) {
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
    }, function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      externalClusterEdges = module.externalClusterEdges;
    }, function (module) {
      hexToPixel = module.hexToPixel;
      hexCornerOffsets = module.hexCornerOffsets;
    }],
    execute: function () {
      exports({
        collectExternalVertices: collectExternalVertices,
        hexVertexKey: hexVertexKey,
        ornamentsRespectMinDistance: ornamentsRespectMinDistance,
        selectNonOverlappingCityOrnaments: selectNonOverlappingCityOrnaments
      });
      cclegacy._RF.push({}, "93dd5i6bEpH/6EYnxn/zDrz", "HexCornerOrnaments", undefined);

      /** Minimum pixel distance between silver corner ornaments. */
      var HEX_ORNAMENT_MIN_DIST = exports('HEX_ORNAMENT_MIN_DIST', 28);
      /** Half-extent of the diamond filigree ornament (for paint + spacing). */
      var HEX_ORNAMENT_SIZE = exports('HEX_ORNAMENT_SIZE', 9);
      /** Quantize vertex pixels so shared corners collapse across cities. */
      function hexVertexKey(x, y) {
        return Math.round(x) + "," + Math.round(y);
      }

      /**
       * External cluster corners only (from external edges). Internal / shared-same-city
       * vertices are never emitted.
       */
      function collectExternalVertices(hexes, hexSize) {
        var corners = hexCornerOffsets(hexSize);
        var external = externalClusterEdges(hexes);
        var seen = new Set();
        var out = [];
        for (var _iterator = _createForOfIteratorHelperLoose(external), _step; !(_step = _iterator()).done;) {
          var item = _step.value;
          var p = hexToPixel(item.hex, hexSize);
          for (var _iterator2 = _createForOfIteratorHelperLoose(item.edges), _step2; !(_step2 = _iterator2()).done;) {
            var ei = _step2.value;
            for (var _i = 0, _arr = [ei, (ei + 1) % 6]; _i < _arr.length; _i++) {
              var ci = _arr[_i];
              var x = p.x + corners[ci].x;
              var y = p.y + corners[ci].y;
              var k = hexVertexKey(x, y);
              if (!seen.has(k)) {
                seen.add(k);
                out.push({
                  x: x,
                  y: y
                });
              }
            }
          }
        }
        return out;
      }

      /**
       * Pick B3 corner ornaments across all cities:
       * - Shared city–city vertices → one owner only (lexicographically smaller code)
       * - Greedy min-distance filter so ornaments never collide
       */
      function selectNonOverlappingCityOrnaments(cities, hexSize, minDist) {
        if (minDist === void 0) {
          minDist = HEX_ORNAMENT_MIN_DIST;
        }
        var claims = new Map();
        var sorted = [].concat(cities).sort(function (a, b) {
          return a.code.localeCompare(b.code);
        });
        for (var _iterator3 = _createForOfIteratorHelperLoose(sorted), _step3; !(_step3 = _iterator3()).done;) {
          var city = _step3.value;
          for (var _iterator5 = _createForOfIteratorHelperLoose(collectExternalVertices(city.hexes, hexSize)), _step5; !(_step5 = _iterator5()).done;) {
            var v = _step5.value;
            var _k = hexVertexKey(v.x, v.y);
            var _entry = claims.get(_k);
            if (!_entry) {
              _entry = {
                x: v.x,
                y: v.y,
                cities: []
              };
              claims.set(_k, _entry);
            }
            if (_entry.cities.indexOf(city.code) < 0) {
              _entry.cities.push(city.code);
            }
          }
        }
        var candidates = [];
        for (var _i2 = 0, _Array$from = Array.from(claims.values()); _i2 < _Array$from.length; _i2++) {
          var entry = _Array$from[_i2];
          candidates.push({
            x: entry.x,
            y: entry.y,
            cityCode: entry.cities[0]
          });
        }
        candidates.sort(function (a, b) {
          return a.y - b.y || a.x - b.x || a.cityCode.localeCompare(b.cityCode);
        });
        var kept = [];
        var minDistSq = minDist * minDist;
        for (var _i3 = 0, _candidates = candidates; _i3 < _candidates.length; _i3++) {
          var c = _candidates[_i3];
          var ok = true;
          for (var _iterator4 = _createForOfIteratorHelperLoose(kept), _step4; !(_step4 = _iterator4()).done;) {
            var k = _step4.value;
            var dx = k.x - c.x;
            var dy = k.y - c.y;
            if (dx * dx + dy * dy < minDistSq) {
              ok = false;
              break;
            }
          }
          if (ok) {
            kept.push(c);
          }
        }
        return kept;
      }

      /** True when every pair of ornaments is ≥ minDist apart. */
      function ornamentsRespectMinDistance(points, minDist) {
        if (minDist === void 0) {
          minDist = HEX_ORNAMENT_MIN_DIST;
        }
        var minDistSq = minDist * minDist;
        for (var i = 0; i < points.length; i += 1) {
          for (var j = i + 1; j < points.length; j += 1) {
            var dx = points[i].x - points[j].x;
            var dy = points[i].y - points[j].y;
            if (dx * dx + dy * dy < minDistSq - 1e-6) {
              return false;
            }
          }
        }
        return true;
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/HexGrid.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc'], function (exports) {
  var _createForOfIteratorHelperLoose, _extends, cclegacy;
  return {
    setters: [function (module) {
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
      _extends = module.extends;
    }, function (module) {
      cclegacy = module.cclegacy;
    }],
    execute: function () {
      exports({
        clusterEdgesAreExternalOnly: clusterEdgesAreExternalOnly,
        clusterHasNoInternalStrokes: clusterHasNoInternalStrokes,
        edgeIndexForNeighborDir: edgeIndexForNeighborDir,
        externalClusterEdges: externalClusterEdges,
        hexDistance: hexDistance,
        hexEqual: hexEqual,
        hexInBounds: hexInBounds,
        hexKey: hexKey,
        hexNeighbors: hexNeighbors,
        hexStepToward: hexStepToward,
        neighborDirForEdgeIndex: neighborDirForEdgeIndex,
        perimeterHexes: perimeterHexes
      });
      cclegacy._RF.push({}, "e7d7fKQCEtBK7WgAkAbil8N", "HexGrid", undefined);
      /** Axial hex coordinates (q, r). */
      /**
       * Axial neighbor deltas (Red Blob Games pointy-top order).
       * With y-up pixel space (`hexToPixel`), visual bearings are:
       * 0=E, 1=SE, 2=SW, 3=W, 4=NW, 5=NE — NOT the y-down "NE/NW/…" labels.
       */
      var AXIAL_DIRS = [{
        q: 1,
        r: 0
      }, {
        q: 1,
        r: -1
      }, {
        q: 0,
        r: -1
      }, {
        q: -1,
        r: 0
      }, {
        q: -1,
        r: 1
      }, {
        q: 0,
        r: 1
      }];

      /**
       * Map AXIAL_DIRS index → pointy-top geometric edge index (corner i → i+1)
       * for y-up `hexCornerOffsets` (edge 0=E, 1=NE, 2=NW, 3=W, 4=SW, 5=SE).
       * Without this remap, diagonal shared edges are stroked as if external (city grid bug).
       */
      var NEIGHBOR_DIR_TO_EDGE = [0, 5, 4, 3, 2, 1];

      /** Geometric edge index facing AXIAL_DIRS[dir] in y-up pixel space. */
      function edgeIndexForNeighborDir(dir) {
        return NEIGHBOR_DIR_TO_EDGE[(dir % 6 + 6) % 6];
      }

      /** Inverse of edgeIndexForNeighborDir (same involution). */
      function neighborDirForEdgeIndex(edge) {
        return NEIGHBOR_DIR_TO_EDGE[(edge % 6 + 6) % 6];
      }
      function hexKey(h) {
        return h.q + "," + h.r;
      }
      function hexEqual(a, b) {
        return a.q === b.q && a.r === b.r;
      }
      function hexDistance(a, b) {
        // Cube distance: x=q, z=r, y=-q-r
        var aq = a.q;
        var ar = a.r;
        var bq = b.q;
        var br = b.r;
        return (Math.abs(aq - bq) + Math.abs(aq + ar - bq - br) + Math.abs(ar - br)) / 2;
      }
      function hexNeighbors(h) {
        return AXIAL_DIRS.map(function (d) {
          return {
            q: h.q + d.q,
            r: h.r + d.r
          };
        });
      }

      /** Hexes on the cluster edge (at least one neighbor outside the set). */
      function perimeterHexes(hexes) {
        if (hexes.length === 0) {
          return [];
        }
        var set = new Set(hexes.map(hexKey));
        return hexes.filter(function (h) {
          return hexNeighbors(h).some(function (n) {
            return !set.has(hexKey(n));
          });
        });
      }

      /**
       * External geometric edge indices (0..5) per hex — only faces toward a neighbor
       * outside the cluster. Indices are pointy-top corner edges (i → i+1), remapped
       * from AXIAL_DIRS via edgeIndexForNeighborDir (y-up safe).
       */
      function externalClusterEdges(hexes) {
        if (hexes.length === 0) {
          return [];
        }
        var set = new Set(hexes.map(hexKey));
        var out = [];
        for (var _iterator = _createForOfIteratorHelperLoose(hexes), _step; !(_step = _iterator()).done;) {
          var h = _step.value;
          var neighbors = hexNeighbors(h);
          var edges = [];
          for (var i = 0; i < neighbors.length; i += 1) {
            if (!set.has(hexKey(neighbors[i]))) {
              edges.push(edgeIndexForNeighborDir(i));
            }
          }
          if (edges.length > 0) {
            // Stable ascending order for tests / deterministic stroke.
            edges.sort(function (a, b) {
              return a - b;
            });
            out.push({
              hex: h,
              edges: edges
            });
          }
        }
        return out;
      }

      /**
       * True when every stroked geometric edge faces outside the set (no internal grid).
       * `stroked.edges` are geometric edge indices (as from externalClusterEdges).
       */
      function clusterEdgesAreExternalOnly(hexes, stroked) {
        var set = new Set(hexes.map(hexKey));
        for (var _iterator2 = _createForOfIteratorHelperLoose(stroked), _step2; !(_step2 = _iterator2()).done;) {
          var item = _step2.value;
          if (!set.has(hexKey(item.hex))) {
            return false;
          }
          var neighbors = hexNeighbors(item.hex);
          for (var _iterator3 = _createForOfIteratorHelperLoose(item.edges), _step3; !(_step3 = _iterator3()).done;) {
            var ei = _step3.value;
            var dir = neighborDirForEdgeIndex(ei);
            var n = neighbors[dir];
            if (!n || set.has(hexKey(n))) {
              return false;
            }
          }
        }
        return true;
      }

      /**
       * True when no stroked geometric edge is shared with another hex in the cluster.
       * Stronger guard than clusterEdgesAreExternalOnly for “no city-internal grid”.
       */
      function clusterHasNoInternalStrokes(hexes, stroked) {
        return clusterEdgesAreExternalOnly(hexes, stroked);
      }
      function hexInBounds(h, width, height) {
        return h.q >= 0 && h.q < width && h.r >= 0 && h.r < height;
      }

      /** Step one hex from `from` toward `to` (greedy). */
      function hexStepToward(from, to) {
        if (hexEqual(from, to)) {
          return _extends({}, from);
        }
        var best = from;
        var bestDist = hexDistance(from, to);
        for (var _iterator4 = _createForOfIteratorHelperLoose(hexNeighbors(from)), _step4; !(_step4 = _iterator4()).done;) {
          var n = _step4.value;
          var d = hexDistance(n, to);
          if (d < bestDist) {
            bestDist = d;
            best = n;
          }
        }
        return best;
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/InfoBoxText.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc'], function (exports) {
  var _createForOfIteratorHelperLoose, cclegacy;
  return {
    setters: [function (module) {
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
    }, function (module) {
      cclegacy = module.cclegacy;
    }],
    execute: function () {
      exports({
        assertInfoBoxPadding: assertInfoBoxPadding,
        contentFitsTier: contentFitsTier,
        estimateCharWidth: estimateCharWidth,
        infoBoxInnerSize: infoBoxInnerSize,
        infoBoxLabelLayout: infoBoxLabelLayout,
        measureInfoBoxText: measureInfoBoxText,
        resolveUiFontSize: resolveUiFontSize,
        resolveUiTextInset: resolveUiTextInset,
        selectInfoBoxTier: selectInfoBoxTier
      });
      cclegacy._RF.push({}, "4c9c4+aLUZC8oxsiMArmKym", "InfoBoxText", undefined);
      /**
       * Guide / info box text layout rules (cc-free so unit tests can import).
       * Text must clear panel chrome; LEFT + CENTER; 10 size tiers by content length.
       *
       * B3 fantasy box: side silver sits ~10–13px from the outer edge (fill starts ~13).
       * The 9-slice corner inset (28) is NOT added on top — that over-pads.
       * Outer padding = chrome (~10) + air (≥10) → 20 so the fill-edge gap is ≥10.
       */

      /**
       * Global text inset from the outer edge of a window/box (px).
       * Minimum requirement is 10; 20 clears fantasy side silver with ≥10 air inside the fill.
       */
      var UI_TEXT_INSET = exports('UI_TEXT_INSET', 20);

      /** @deprecated Use UI_TEXT_INSET — kept as alias for existing call sites / tests. */
      var INFO_BOX_TEXT_PADDING = exports('INFO_BOX_TEXT_PADDING', UI_TEXT_INSET);

      /**
       * Absolute floor for any text↔edge gap (px). Compact controls (rail/tabs)
       * may use this when UI_TEXT_INSET would collapse the content area.
       */
      var UI_TEXT_INSET_MIN = exports('UI_TEXT_INSET_MIN', 10);

      /**
       * Global minimum font size (px). Body labels (e.g. CityPop "인구") and all
       * HUD/rail/button text must be ≥ this. Never shrink below — grow the box instead.
       * Value = prior floor 14 + 1pt (user bump).
       */
      var UI_FONT_MIN = exports('UI_FONT_MIN', 15);

      /** Panel / section titles (city name, stub title, WorldSelect title plate). */
      var UI_FONT_TITLE = exports('UI_FONT_TITLE', 18);

      /** Default body copy size (≥ UI_FONT_MIN). */
      var UI_FONT_BODY = exports('UI_FONT_BODY', 15);

      /** Clamp a requested font size up to the global floor (never shrink). */
      function resolveUiFontSize(requested, floor) {
        if (floor === void 0) {
          floor = UI_FONT_MIN;
        }
        var n = Number.isFinite(requested) ? Math.floor(requested) : floor;
        return Math.max(floor, n);
      }

      /**
       * Pick usable padding for a box of the given size.
       * Always ≥ UI_TEXT_INSET_MIN; prefers UI_TEXT_INSET when the box is large enough.
       */
      function resolveUiTextInset(boxW, boxH, preferred) {
        if (preferred === void 0) {
          preferred = UI_TEXT_INSET;
        }
        var room = Math.min(boxW, boxH);
        // Leave at least ~font-sized content strip after 2× padding.
        var maxPad = Math.max(UI_TEXT_INSET_MIN, Math.floor(room / 2) - 6);
        return Math.max(UI_TEXT_INSET_MIN, Math.min(preferred, maxPad));
      }
      /**
       * Ten fixed size tiers for guide/info boxes (short text → smaller tier).
       * Content area = (w|h) − 2×UI_TEXT_INSET.
       */
      var INFO_BOX_SIZE_TIERS = exports('INFO_BOX_SIZE_TIERS', [{
        id: 'XS',
        w: 220,
        h: 100
      }, {
        id: 'S',
        w: 280,
        h: 130
      }, {
        id: 'M',
        w: 340,
        h: 170
      }, {
        id: 'L',
        w: 400,
        h: 210
      }, {
        id: 'XL',
        w: 460,
        h: 250
      }, {
        id: '2XL',
        w: 500,
        h: 290
      }, {
        id: '3XL',
        w: 540,
        h: 330
      }, {
        id: '4XL',
        w: 580,
        h: 370
      }, {
        id: '5XL',
        w: 620,
        h: 420
      }, {
        id: 'XXL',
        w: 660,
        h: 480
      }]);
      /** Rough CJK-aware width estimate (no canvas measure). */
      function estimateCharWidth(ch, fontSize) {
        var _ch$codePointAt;
        if (!ch) {
          return 0;
        }
        var code = (_ch$codePointAt = ch.codePointAt(0)) != null ? _ch$codePointAt : 0;
        if (code >= 0x1100 && code <= 0x11ff || code >= 0x3130 && code <= 0x318f || code >= 0xac00 && code <= 0xd7a3 || code >= 0x3000 && code <= 0x9fff || code >= 0xff00 && code <= 0xffef) {
          return fontSize;
        }
        if (code <= 0x7f) {
          return fontSize * 0.55;
        }
        return fontSize * 0.75;
      }
      function measureInfoBoxText(text, fontSize, lineHeight) {
        if (lineHeight === void 0) {
          lineHeight = fontSize * 1.35;
        }
        var raw = text != null ? text : '';
        var lines = raw.length === 0 ? [''] : raw.split('\n');
        var maxLineWidth = 0;
        var chars = 0;
        for (var _iterator = _createForOfIteratorHelperLoose(lines), _step; !(_step = _iterator()).done;) {
          var line = _step.value;
          chars += line.length;
          var w = 0;
          for (var _iterator2 = _createForOfIteratorHelperLoose(line), _step2; !(_step2 = _iterator2()).done;) {
            var ch = _step2.value;
            w += estimateCharWidth(ch, fontSize);
          }
          if (w > maxLineWidth) {
            maxLineWidth = w;
          }
        }
        return {
          chars: chars,
          lines: lines.length,
          maxLineWidth: maxLineWidth,
          blockHeight: Math.max(lineHeight, lines.length * lineHeight)
        };
      }
      function contentFitsTier(tier, metrics, padding) {
        if (padding === void 0) {
          padding = UI_TEXT_INSET;
        }
        var innerW = tier.w - padding * 2;
        var innerH = tier.h - padding * 2;
        return metrics.maxLineWidth <= innerW + 0.5 && metrics.blockHeight <= innerH + 0.5;
      }

      /** Pick the smallest tier that fits the text; falls back to XXL. */
      function selectInfoBoxTier(text, fontSize, padding) {
        if (fontSize === void 0) {
          fontSize = UI_FONT_MIN;
        }
        if (padding === void 0) {
          padding = UI_TEXT_INSET;
        }
        var metrics = measureInfoBoxText(text, fontSize);
        for (var _iterator3 = _createForOfIteratorHelperLoose(INFO_BOX_SIZE_TIERS), _step3; !(_step3 = _iterator3()).done;) {
          var tier = _step3.value;
          if (contentFitsTier(tier, metrics, padding)) {
            return tier;
          }
        }
        return INFO_BOX_SIZE_TIERS[INFO_BOX_SIZE_TIERS.length - 1];
      }
      function infoBoxInnerSize(tier, padding) {
        if (padding === void 0) {
          padding = UI_TEXT_INSET;
        }
        return {
          w: Math.max(1, tier.w - padding * 2),
          h: Math.max(1, tier.h - padding * 2)
        };
      }

      /** Layout numbers for LEFT+CENTER inset text inside a box. */
      function infoBoxLabelLayout(boxW, boxH, opts) {
        var _opts$padding, _opts$extraLeft, _opts$centerY;
        var padding = (_opts$padding = opts == null ? void 0 : opts.padding) != null ? _opts$padding : resolveUiTextInset(boxW, boxH);
        var extraLeft = (_opts$extraLeft = opts == null ? void 0 : opts.extraLeft) != null ? _opts$extraLeft : 0;
        var centerY = (_opts$centerY = opts == null ? void 0 : opts.centerY) != null ? _opts$centerY : 0;
        return {
          x: -boxW / 2 + padding + extraLeft,
          y: centerY,
          w: Math.max(1, boxW - padding * 2 - extraLeft),
          h: Math.max(1, boxH - padding * 2)
        };
      }

      /** Assert helpers for unit tests (no Cocos). */
      function assertInfoBoxPadding(boxW, boxH, labelLocalX, labelW, labelH, padding) {
        if (padding === void 0) {
          padding = UI_TEXT_INSET;
        }
        var left = labelLocalX;
        var right = labelLocalX + labelW;
        var top = labelH / 2;
        var bottom = -labelH / 2;
        return left >= -boxW / 2 + padding - 0.01 && right <= boxW / 2 - padding + 0.01 && top <= boxH / 2 - padding + 0.01 && bottom >= -boxH / 2 + padding - 0.01;
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/JsonRepository.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc'], function (exports) {
  var _asyncToGenerator, _regeneratorRuntime, cclegacy;
  return {
    setters: [function (module) {
      _asyncToGenerator = module.asyncToGenerator;
      _regeneratorRuntime = module.regeneratorRuntime;
    }, function (module) {
      cclegacy = module.cclegacy;
    }],
    execute: function () {
      exports({
        loadJson: loadJson,
        loadJsonOrNull: loadJsonOrNull,
        setJsonReader: setJsonReader
      });
      cclegacy._RF.push({}, "d158dNAo3ZExKyyOfJhZRGN", "JsonRepository", undefined);
      /**
       * Loads game JSON from assets/resources/data.
       * Node/tests use filesystem; Cocos runtime can inject a reader.
       * Game content must never be hardcoded in callers.
       */
      var injectedReader = null;

      /** Override reader (Cocos resources.load adapter or test doubles). */
      function setJsonReader(reader) {
        injectedReader = reader;
      }
      function loadJson(_x) {
        return _loadJson.apply(this, arguments);
      }
      function _loadJson() {
        _loadJson = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee(relativePath) {
          return _regeneratorRuntime().wrap(function _callee$(_context) {
            while (1) switch (_context.prev = _context.next) {
              case 0:
                if (!injectedReader) {
                  _context.next = 4;
                  break;
                }
                _context.next = 3;
                return injectedReader(relativePath);
              case 3:
                return _context.abrupt("return", _context.sent);
              case 4:
                throw new Error("JsonReader not set. Call setJsonReader before loadJson(\"" + relativePath + "\")");
              case 5:
              case "end":
                return _context.stop();
            }
          }, _callee);
        }));
        return _loadJson.apply(this, arguments);
      }
      function loadJsonOrNull(_x2) {
        return _loadJsonOrNull.apply(this, arguments);
      }
      function _loadJsonOrNull() {
        _loadJsonOrNull = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee2(relativePath) {
          return _regeneratorRuntime().wrap(function _callee2$(_context2) {
            while (1) switch (_context2.prev = _context2.next) {
              case 0:
                _context2.prev = 0;
                _context2.next = 3;
                return loadJson(relativePath);
              case 3:
                return _context2.abrupt("return", _context2.sent);
              case 6:
                _context2.prev = 6;
                _context2.t0 = _context2["catch"](0);
                return _context2.abrupt("return", null);
              case 9:
              case "end":
                return _context2.stop();
            }
          }, _callee2, null, [[0, 6]]);
        }));
        return _loadJsonOrNull.apply(this, arguments);
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/LocalStorageSaveStorage.ts", ['cc', './SaveManager.ts'], function (exports) {
  var cclegacy, MemorySaveStorage;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      MemorySaveStorage = module.MemorySaveStorage;
    }],
    execute: function () {
      exports({
        createPersistentSaveStorage: createPersistentSaveStorage,
        resolveWebStorage: resolveWebStorage
      });
      cclegacy._RF.push({}, "007c9BzCs1BJJ0vizyc+LSG", "LocalStorageSaveStorage", undefined);
      /**
       * Persistent save backend using browser/Cocos localStorage.
       * Falls back to MemorySaveStorage when localStorage is unavailable.
       */
      var LocalStorageSaveStorage = exports('LocalStorageSaveStorage', /*#__PURE__*/function () {
        function LocalStorageSaveStorage(prefix, store) {
          this.prefix = prefix;
          this.store = store;
        }
        var _proto = LocalStorageSaveStorage.prototype;
        _proto.write = function write(slot, raw) {
          this.store.setItem(this.key(slot), raw);
        };
        _proto.read = function read(slot) {
          return this.store.getItem(this.key(slot));
        };
        _proto.remove = function remove(slot) {
          this.store.removeItem(this.key(slot));
        };
        _proto.key = function key(slot) {
          return "" + this.prefix + slot;
        };
        return LocalStorageSaveStorage;
      }());
      function resolveWebStorage() {
        try {
          var g = globalThis;
          if (!g.localStorage) {
            return null;
          }
          var probe = '__sam2ex_probe__';
          g.localStorage.setItem(probe, '1');
          g.localStorage.removeItem(probe);
          return g.localStorage;
        } catch (_unused) {
          return null;
        }
      }

      /** Prefer localStorage; otherwise in-memory. */
      function createPersistentSaveStorage(keyPrefix) {
        var web = resolveWebStorage();
        if (web) {
          return new LocalStorageSaveStorage(keyPrefix, web);
        }
        return new MemorySaveStorage();
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/Loyalty.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc'], function (exports) {
  var _createForOfIteratorHelperLoose, cclegacy;
  return {
    setters: [function (module) {
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
    }, function (module) {
      cclegacy = module.cclegacy;
    }],
    execute: function () {
      cclegacy._RF.push({}, "ac24f40UQxKOK8VR7Hny2oV", "Loyalty", undefined);
      /**
       * Per-turn loyalty: 민심 보정 + 봉록 보정 − 패전 보정.
       * defeatCodes: generals who lost a battle this turn (filled by battle step later).
       */
      var Loyalty = exports('Loyalty', /*#__PURE__*/function () {
        function Loyalty() {}
        Loyalty.applyTurn = function applyTurn(state, balance, defeatCodes) {
          if (defeatCodes === void 0) {
            defeatCodes = new Set();
          }
          var r = balance.recruit;
          var notes = [];
          var _loop = function _loop() {
              var general = _step.value;
              if (general.factionId === null) {
                return 0; // continue
              }

              var faction = state.getFaction(general.factionId);
              if (!faction) {
                return 0; // continue
              }

              var moralePart = 0;
              if (general.cityCode) {
                var city = state.getCity(general.cityCode);
                if (city) {
                  moralePart = city.morale * r.moraleLoyaltyCoef;
                }
              }
              var memberCount = [].concat(state.generals.values()).filter(function (g) {
                return g.factionId === faction.id;
              }).length;
              var goldPer = faction.gold / Math.max(1, memberCount);
              var salaryPart = goldPer >= r.salaryGoldPerGeneral ? r.salaryLoyaltyCoef * 10 : 0;
              var defeatPart = defeatCodes.has(general.code) ? r.defeatLoyaltyPenalty : 0;
              var delta = Math.floor(moralePart + salaryPart - defeatPart);
              general.loyalty = Math.max(r.loyaltyMin, Math.min(r.loyaltyMax, general.loyalty + delta));
              notes.push({
                code: general.code,
                delta: delta,
                loyalty: general.loyalty
              });
            },
            _ret;
          for (var _iterator = _createForOfIteratorHelperLoose(state.generals.values()), _step; !(_step = _iterator()).done;) {
            _ret = _loop();
            if (_ret === 0) continue;
          }
          return notes;
        };
        return Loyalty;
      }());
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/main", ['./CityState.ts', './EventBus.ts', './Faction.ts', './GameBootstrap.ts', './GameState.ts', './GeneralState.ts', './SeededRng.ts', './WorldId.ts', './AssetsManifest.ts', './BalanceConfig.ts', './CocosJsonReader.ts', './DataLoader.ts', './JsonRepository.ts', './UiStrings.ts', './WorldCatalog.ts', './fieldMap.ts', './normalize.ts', './types.ts', './worldRules.ts', './AIController.ts', './AdvisorPreview.ts', './Affinity.ts', './Captive.ts', './Command.ts', './Domestic.ts', './DomesticBudget.ts', './DomesticSuccess.ts', './Economy.ts', './EnvoyScore.ts', './GarrisonPlacement.ts', './Loyalty.ts', './MapEncounter.ts', './OfficerPick.ts', './OfficerPower.ts', './PlayerHomeCity.ts', './Recruit.ts', './ScenarioLoader.ts', './Search.ts', './TurnEngine.ts', './Victory.ts', './AutoBattle.ts', './BattleBoard.ts', './HexGrid.ts', './Recovery.ts', './UnitType.ts', './WallRule.ts', './OwnershipPartition.ts', './RoadGraph.ts', './SilhouetteProvider.ts', './TerrainLayer.ts', './TerrainMove.ts', './WorldHexGeom.ts', './WorldHexMap.ts', './LocalStorageSaveStorage.ts', './SaveManager.ts', './SaveSchema.ts', './CityPanel.ts', './CommandPanel.ts', './GeneralList.ts', './MapScene.ts', './SceneUiUtil.ts', './WorldSelectLogic.ts', './WorldSelectScene.ts', './CityLabelLayout.ts', './CityNamePlate.ts', './CityPanelLogic.ts', './CommandPanelLogic.ts', './DomesticConfirmPanel.ts', './DomesticScroll.ts', './GameSession.ts', './GeneralListLogic.ts', './HexCornerOrnaments.ts', './MapConfig.ts', './MapLogic.ts', './MapPanPolicy.ts', './MapZoomPolicy.ts', './OfficerPickOverlay.ts', './StartSetupOverlay.ts', './WorldHexRenderer.ts', './InfoBoxText.ts', './Rtk14HudBuilder.ts', './Rtk14UiTextures.ts', './Rtk14UiTheme.ts', './StrategyHud.ts', './UiExclusivePresenter.ts'], function () {
  return {
    setters: [null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null],
    execute: function () {}
  };
});

System.register("chunks:///_virtual/MapConfig.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './JsonRepository.ts'], function (exports) {
  var _asyncToGenerator, _regeneratorRuntime, _extends, cclegacy, loadJson;
  return {
    setters: [function (module) {
      _asyncToGenerator = module.asyncToGenerator;
      _regeneratorRuntime = module.regeneratorRuntime;
      _extends = module.extends;
    }, function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      loadJson = module.loadJson;
    }],
    execute: function () {
      exports({
        cityBorderColor: cityBorderColor,
        cityBorderKind: cityBorderKind,
        factionColor: factionColor,
        fantasyTerritoryFill: fantasyTerritoryFill,
        loadMapUiConfig: loadMapUiConfig,
        resetMapUiConfigCache: resetMapUiConfigCache
      });
      cclegacy._RF.push({}, "1f39doQN6lFtprQb6/eZptd", "MapConfig", undefined);

      /** B3 Fantasy UI Box tokens for city-territory hex clusters (color + silver outline). */

      var DEFAULT_DOMESTIC_COMMANDS = ['농업개발', '상업개발', '방어강화', '징병', '등용'];
      var DEFAULT_OWN_BORDER = '#2ecc71';
      /** Yellow-gold: readable on white plates, distinct from orange fill. */
      var DEFAULT_NEUTRAL_BORDER = '#d4af37';
      var DEFAULT_NEUTRAL_FILL = '#e67e22';
      var DEFAULT_ENEMY_BORDER = '#e74c3c';
      var DEFAULT_NAME_PLATE_BG = '#f3e6c8';

      /** Defaults match Rtk14UiTheme B3 Fantasy UI Box (CC0) palette. */
      var DEFAULT_FANTASY_BOX = exports('DEFAULT_FANTASY_BOX', {
        fill: '#ab4223',
        fillDark: '#5a2818',
        borderOuter: '#f0f0f0',
        borderMid: '#6e6e6e',
        borderInner: '#d8d8d8',
        selectedOuter: '#ffffff',
        selectedMid: '#8a8a8a',
        selectedInner: '#f5f5f5',
        factionTint: 0.22,
        ownershipTint: 0.12
      });
      var cached = null;
      function clamp01(n) {
        if (Number.isNaN(n)) {
          return 0;
        }
        return Math.max(0, Math.min(1, n));
      }
      function mergeFantasyBox(raw) {
        var _src$fill, _src$fillDark, _src$borderOuter, _src$borderMid, _src$borderInner, _src$selectedOuter, _src$selectedMid, _src$selectedInner, _src$factionTint, _src$ownershipTint;
        var src = raw != null ? raw : {};
        return {
          fill: (_src$fill = src.fill) != null ? _src$fill : DEFAULT_FANTASY_BOX.fill,
          fillDark: (_src$fillDark = src.fillDark) != null ? _src$fillDark : DEFAULT_FANTASY_BOX.fillDark,
          borderOuter: (_src$borderOuter = src.borderOuter) != null ? _src$borderOuter : DEFAULT_FANTASY_BOX.borderOuter,
          borderMid: (_src$borderMid = src.borderMid) != null ? _src$borderMid : DEFAULT_FANTASY_BOX.borderMid,
          borderInner: (_src$borderInner = src.borderInner) != null ? _src$borderInner : DEFAULT_FANTASY_BOX.borderInner,
          selectedOuter: (_src$selectedOuter = src.selectedOuter) != null ? _src$selectedOuter : DEFAULT_FANTASY_BOX.selectedOuter,
          selectedMid: (_src$selectedMid = src.selectedMid) != null ? _src$selectedMid : DEFAULT_FANTASY_BOX.selectedMid,
          selectedInner: (_src$selectedInner = src.selectedInner) != null ? _src$selectedInner : DEFAULT_FANTASY_BOX.selectedInner,
          factionTint: clamp01((_src$factionTint = src.factionTint) != null ? _src$factionTint : DEFAULT_FANTASY_BOX.factionTint),
          ownershipTint: clamp01((_src$ownershipTint = src.ownershipTint) != null ? _src$ownershipTint : DEFAULT_FANTASY_BOX.ownershipTint)
        };
      }
      function parseRgb(hex) {
        var raw = hex.replace('#', '');
        var n = parseInt(raw, 16);
        return {
          r: n >> 16 & 255,
          g: n >> 8 & 255,
          b: n & 255
        };
      }
      function toHex(r, g, b) {
        var clamp = function clamp(v) {
          return Math.max(0, Math.min(255, Math.round(v)));
        };
        return "#" + clamp(r).toString(16).padStart(2, '0') + ("" + clamp(g).toString(16).padStart(2, '0')) + ("" + clamp(b).toString(16).padStart(2, '0'));
      }
      function lerpHex(a, b, t) {
        var pa = parseRgb(a);
        var pb = parseRgb(b);
        var u = clamp01(t);
        return toHex(pa.r + (pb.r - pa.r) * u, pa.g + (pb.g - pa.g) * u, pa.b + (pb.b - pa.b) * u);
      }

      /**
       * Legacy helper kept for tests / experiments — city territory fill uses raw
       * faction / neutral colors again; only the exterior outline stays B3 silver.
       */
      function fantasyTerritoryFill(factionColorHex, ownershipBorderHex, tokens) {
        if (tokens === void 0) {
          tokens = DEFAULT_FANTASY_BOX;
        }
        var mahogany = lerpHex(tokens.fillDark, tokens.fill, 0.62);
        var withFaction = lerpHex(mahogany, factionColorHex, tokens.factionTint);
        return lerpHex(withFaction, ownershipBorderHex, tokens.ownershipTint);
      }
      function loadMapUiConfig() {
        return _loadMapUiConfig.apply(this, arguments);
      }
      function _loadMapUiConfig() {
        _loadMapUiConfig = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee() {
          var _ref, _raw$neutralFill, _raw$ownBorder, _raw$neutralBorder, _raw$enemyBorder, _raw$namePlateBg, _raw$domesticColors;
          var raw, domesticCommands, neutralFill;
          return _regeneratorRuntime().wrap(function _callee$(_context) {
            while (1) switch (_context.prev = _context.next) {
              case 0:
                if (!cached) {
                  _context.next = 2;
                  break;
                }
                return _context.abrupt("return", cached);
              case 2:
                _context.next = 4;
                return loadJson('ui_map.json');
              case 4:
                raw = _context.sent;
                domesticCommands = (raw.domesticCommands && raw.domesticCommands.length > 0 ? raw.domesticCommands : DEFAULT_DOMESTIC_COMMANDS).slice();
                neutralFill = (_ref = (_raw$neutralFill = raw.neutralFill) != null ? _raw$neutralFill : raw.neutralColor) != null ? _ref : DEFAULT_NEUTRAL_FILL;
                cached = _extends({}, raw, {
                  neutralColor: neutralFill,
                  neutralFill: neutralFill,
                  ownBorder: (_raw$ownBorder = raw.ownBorder) != null ? _raw$ownBorder : DEFAULT_OWN_BORDER,
                  neutralBorder: (_raw$neutralBorder = raw.neutralBorder) != null ? _raw$neutralBorder : DEFAULT_NEUTRAL_BORDER,
                  enemyBorder: (_raw$enemyBorder = raw.enemyBorder) != null ? _raw$enemyBorder : DEFAULT_ENEMY_BORDER,
                  namePlateBg: (_raw$namePlateBg = raw.namePlateBg) != null ? _raw$namePlateBg : DEFAULT_NAME_PLATE_BG,
                  fantasyBox: mergeFantasyBox(raw.fantasyBox),
                  domesticCommands: domesticCommands,
                  domesticColors: (_raw$domesticColors = raw.domesticColors) != null ? _raw$domesticColors : {}
                });
                return _context.abrupt("return", cached);
              case 9:
              case "end":
                return _context.stop();
            }
          }, _callee);
        }));
        return _loadMapUiConfig.apply(this, arguments);
      }
      function resetMapUiConfigCache() {
        cached = null;
      }
      function factionColor(config, factionId) {
        if (!factionId) {
          var _config$neutralFill;
          return (_config$neutralFill = config.neutralFill) != null ? _config$neutralFill : config.neutralColor;
        }
        if (config.factionColors[factionId]) {
          return config.factionColors[factionId];
        }
        var idx = Math.abs(hashString(factionId)) % config.fallbackFactionColors.length;
        return config.fallbackFactionColors[idx];
      }

      /** Relation of a city owner to the human player faction. */
      function cityBorderKind(cityFactionId, playerFactionId) {
        if (!cityFactionId) {
          return 'neutral';
        }
        if (cityFactionId === playerFactionId) {
          return 'own';
        }
        return 'enemy';
      }
      function cityBorderColor(config, kind) {
        if (kind === 'own') {
          return config.ownBorder;
        }
        if (kind === 'neutral') {
          return config.neutralBorder;
        }
        return config.enemyBorder;
      }
      function hashString(value) {
        var h = 0;
        for (var i = 0; i < value.length; i += 1) {
          h = h * 31 + value.charCodeAt(i) | 0;
        }
        return h;
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/MapEncounter.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './SeededRng.ts', './Captive.ts', './AutoBattle.ts', './Recovery.ts', './UnitType.ts'], function (exports) {
  var _createForOfIteratorHelperLoose, _asyncToGenerator, _regeneratorRuntime, cclegacy, SeededRng, Captive, AutoBattle, Recovery, loadUnitTypes;
  return {
    setters: [function (module) {
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
      _asyncToGenerator = module.asyncToGenerator;
      _regeneratorRuntime = module.regeneratorRuntime;
    }, function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      SeededRng = module.SeededRng;
    }, function (module) {
      Captive = module.Captive;
    }, function (module) {
      AutoBattle = module.AutoBattle;
    }, function (module) {
      Recovery = module.Recovery;
    }, function (module) {
      loadUnitTypes = module.loadUnitTypes;
    }],
    execute: function () {
      cclegacy._RF.push({}, "1069a4nW9FLTobPlXFh8ufs", "MapEncounter", undefined);
      /**
       * Map-level 출진 → hex auto-battle entry point.
       * target = 공격 대상 도시코드.
       */
      var MapEncounter = exports('MapEncounter', /*#__PURE__*/function () {
        function MapEncounter() {
          this.unitTypes = null;
        }
        var _proto = MapEncounter.prototype;
        _proto.ensureUnitTypes = /*#__PURE__*/function () {
          var _ensureUnitTypes = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee() {
            return _regeneratorRuntime().wrap(function _callee$(_context) {
              while (1) switch (_context.prev = _context.next) {
                case 0:
                  if (this.unitTypes) {
                    _context.next = 4;
                    break;
                  }
                  _context.next = 3;
                  return loadUnitTypes();
                case 3:
                  this.unitTypes = _context.sent;
                case 4:
                  return _context.abrupt("return", this.unitTypes);
                case 5:
                case "end":
                  return _context.stop();
              }
            }, _callee, this);
          }));
          function ensureUnitTypes() {
            return _ensureUnitTypes.apply(this, arguments);
          }
          return ensureUnitTypes;
        }();
        _proto.setUnitTypes = function setUnitTypes(types) {
          this.unitTypes = types;
        };
        _proto.resolve = function resolve(state, cmd, balance, onDefeat) {
          var types = this.unitTypes;
          if (!types) {
            return {
              command: cmd,
              ok: false,
              message: 'unit types not loaded'
            };
          }
          if (!cmd.cityCode || !cmd.target || cmd.generalCode === undefined) {
            return {
              command: cmd,
              ok: false,
              message: '출진 requires cityCode, generalCode, target city'
            };
          }
          var from = state.getCity(cmd.cityCode);
          var to = state.getCity(cmd.target);
          if (!from || from.factionId !== cmd.factionId) {
            return {
              command: cmd,
              ok: false,
              message: 'invalid origin city'
            };
          }
          if (!to) {
            return {
              command: cmd,
              ok: false,
              message: "unknown target city " + cmd.target
            };
          }
          if (to.factionId === cmd.factionId) {
            return {
              command: cmd,
              ok: false,
              message: 'cannot attack own city'
            };
          }
          var officer = state.getGeneral(cmd.generalCode);
          if (!officer || officer.cityCode !== from.code) {
            return {
              command: cmd,
              ok: false,
              message: 'officer not in origin city'
            };
          }
          var defaultType = balance.battle.defaultUnitType;
          var allowed = types.filter(function (t) {
            return t.worlds.includes(state.world);
          }).map(function (t) {
            return t.id;
          });
          var unitTypeId = allowed.includes(defaultType) ? defaultType : allowed[0];
          if (to.factionId === null && to.garrison.length === 0 && to.troops <= 0) {
            this.transferCity(state, to.code, cmd.factionId, null);
            this.moveGarrison(state, from, to);
            return {
              command: cmd,
              ok: true,
              message: "occupied empty city " + to.code
            };
          }
          var attackers = (from.garrison.length > 0 ? from.garrison : [cmd.generalCode]).map(function (code) {
            return {
              generalCode: code,
              unitTypeId: unitTypeId,
              troops: Math.max(1, Math.floor(from.troops / Math.max(1, from.garrison.length || 1)))
            };
          });
          var defenders;
          if (to.garrison.length > 0) {
            defenders = to.garrison.map(function (code) {
              return {
                generalCode: code,
                unitTypeId: unitTypeId,
                troops: Math.max(1, Math.floor(to.troops / Math.max(1, to.garrison.length)))
              };
            });
          } else {
            defenders = [{
              generalCode: -1,
              unitTypeId: unitTypeId,
              troops: Math.max(1, to.troops)
            }];
          }
          var seed = state.rngSeed + state.turn * 7919 + cmd.generalCode * 13;
          var battle = AutoBattle.run({
            attackers: attackers,
            defenders: defenders,
            cityDefense: to.defense,
            hasWall: true
          }, balance, types, this.buildGeneralMap(state), seed);
          officer.status = '출진';
          from.troops = battle.remainingAttackerTroops;
          to.troops = battle.remainingDefenderTroops;
          if (battle.outcome === 'attacker_win') {
            var defenderCodes = [].concat(to.garrison);
            for (var _iterator = _createForOfIteratorHelperLoose(defenderCodes), _step; !(_step = _iterator()).done;) {
              var code = _step.value;
              onDefeat(code);
              var g = state.getGeneral(code);
              if (g) {
                // Soften HP before capture roll (injured bonus applies).
                g.hp = Math.max(1, Math.floor(g.hp * 0.3));
                g.status = '부상';
              }
            }
            var atkForce = attackers.reduce(function (sum, u) {
              var _cat$stats$force;
              var cat = state.generalCatalog.get(u.generalCode);
              return sum + ((_cat$stats$force = cat == null ? void 0 : cat.stats.force) != null ? _cat$stats$force : 0);
            }, 0);
            var battleRng = new SeededRng(seed);
            Captive.tryCaptureDefenders(state, defenderCodes, cmd.factionId, to.code, atkForce, battleRng, balance);
            to.garrison = [];
            var oldOwner = to.factionId;
            this.transferCity(state, to.code, cmd.factionId, oldOwner);
            this.moveGarrison(state, from, to);
            var winnerFaction = state.getFaction(cmd.factionId);
            if (winnerFaction) {
              var _winnerFaction$presti;
              winnerFaction.prestige = Math.min(100, ((_winnerFaction$presti = winnerFaction.prestige) != null ? _winnerFaction$presti : 50) + 1);
            }
            return {
              command: cmd,
              ok: true,
              message: "battle win " + from.code + "->" + to.code + " turns=" + battle.turns,
              battle: battle
            };
          }
          if (battle.outcome === 'defender_win') {
            for (var _iterator2 = _createForOfIteratorHelperLoose(from.garrison), _step2; !(_step2 = _iterator2()).done;) {
              var _code = _step2.value;
              onDefeat(_code);
            }
            officer.status = '부상';
            officer.hp = Math.max(1, Math.floor(officer.hp * 0.3));
            return {
              command: cmd,
              ok: false,
              message: "battle lose " + from.code + "->" + to.code + " turns=" + battle.turns,
              battle: battle
            };
          }
          officer.status = '대기';
          return {
            command: cmd,
            ok: true,
            message: "battle draw " + from.code + "->" + to.code + " turns=" + battle.turns,
            battle: battle
          };
        };
        MapEncounter.applyCityRecovery = function applyCityRecovery(state, balance) {
          var notes = [];
          for (var _iterator3 = _createForOfIteratorHelperLoose(state.cities.values()), _step3; !(_step3 = _iterator3()).done;) {
            var city = _step3.value;
            if (!city.factionId) {
              continue;
            }
            var gain = Recovery.troopRecoveryAmount(city.morale, balance.battle.troopMax, balance.battle.troopRecoveryBase, balance.battle.recoveryRate);
            if (gain > 0) {
              city.troops = Math.min(balance.battle.troopMax, city.troops + gain);
              notes.push("recovery " + city.code + " +" + gain);
            }
          }
          return notes;
        };
        _proto.transferCity = function transferCity(state, cityCode, winnerId, loserId) {
          var city = state.getCity(cityCode);
          city.factionId = winnerId;
          var winner = state.getFaction(winnerId);
          if (winner && !winner.cities.includes(cityCode)) {
            winner.cities.push(cityCode);
          }
          if (loserId) {
            var loser = state.getFaction(loserId);
            if (loser) {
              loser.cities = loser.cities.filter(function (c) {
                return c !== cityCode;
              });
            }
          }
        };
        _proto.moveGarrison = function moveGarrison(state, from, to) {
          var moving = [].concat(from.garrison);
          for (var _iterator4 = _createForOfIteratorHelperLoose(moving), _step4; !(_step4 = _iterator4()).done;) {
            var code = _step4.value;
            var g = state.getGeneral(code);
            if (!g) {
              continue;
            }
            g.cityCode = to.code;
            g.status = '대기';
          }
          to.garrison = moving;
          from.garrison = [];
        };
        _proto.buildGeneralMap = function buildGeneralMap(state) {
          var map = new Map(state.generalCatalog);
          if (!map.has(-1)) {
            map.set(-1, {
              code: -1,
              name: '수비병',
              gender: '남',
              age: 20,
              world: state.world,
              origin: '미분류',
              race: '인간',
              job: '무장',
              stats: {
                force: 400,
                intel: 300,
                politics: 300,
                charm: 300,
                magic: 200,
                science: 200,
                stamina: 400
              }
            });
          }
          return map;
        };
        return MapEncounter;
      }());
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/MapLogic.ts", ['cc', './MapConfig.ts'], function (exports) {
  var cclegacy, factionColor;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      factionColor = module.factionColor;
    }],
    execute: function () {
      cclegacy._RF.push({}, "9916cf+y+tPpYAu/KLMmFd3", "MapLogic", undefined);
      /** Map presentation helpers — ownership color only, no rule math. */
      var MapLogic = exports('MapLogic', /*#__PURE__*/function () {
        function MapLogic(config) {
          this.config = config;
        }
        var _proto = MapLogic.prototype;
        _proto.markers = function markers(state) {
          var list = [];
          // Array.from — web-desktop breaks [...map] / for-of helpers in some bundles.
          for (var _i = 0, _Array$from = Array.from(state.cityCatalog.entries()); _i < _Array$from.length; _i++) {
            var _runtime$factionId, _city$country, _city$region, _ref, _runtime$population;
            var _Array$from$_i = _Array$from[_i],
              code = _Array$from$_i[0],
              city = _Array$from$_i[1];
            var runtime = state.getCity(code);
            var factionId = (_runtime$factionId = runtime == null ? void 0 : runtime.factionId) != null ? _runtime$factionId : null;
            list.push({
              code: code,
              name: city.name,
              factionId: factionId,
              color: factionColor(this.config, factionId),
              country: (_city$country = city.country) != null ? _city$country : '',
              region: (_city$region = city.region) != null ? _city$region : '',
              population: (_ref = (_runtime$population = runtime == null ? void 0 : runtime.population) != null ? _runtime$population : city.population) != null ? _ref : 0
            });
          }
          return list.sort(function (a, b) {
            return a.code.localeCompare(b.code);
          });
        };
        return MapLogic;
      }());
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/MapPanPolicy.ts", ['cc'], function (exports) {
  var cclegacy;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
    }],
    execute: function () {
      exports('shouldApplyMapPan', shouldApplyMapPan);
      cclegacy._RF.push({}, "c3923H/gotHsaVkQ8zfmzdJ", "MapPanPolicy", undefined);
      /**
       * Pure pan gate for MapScene pointer paths (DOM bridge + MapRoot mouse/touch).
       * Hover / cursor move without an active press must never translate the map.
       */
      function shouldApplyMapPan(pointerDown, mouseButtons) {
        if (!pointerDown) {
          return false;
        }
        // When MouseEvent.buttons is known, primary must still be held (lost mouseup).
        if (typeof mouseButtons === 'number' && (mouseButtons & 1) === 0) {
          return false;
        }
        return true;
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/MapScene.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './GameBootstrap.ts', './WorldId.ts', './UiStrings.ts', './WorldHexMap.ts', './HexGrid.ts', './CityPanel.ts', './CommandPanel.ts', './GeneralList.ts', './DomesticConfirmPanel.ts', './DomesticScroll.ts', './StartSetupOverlay.ts', './AdvisorPreview.ts', './MapPanPolicy.ts', './MapZoomPolicy.ts', './WorldHexRenderer.ts', './CityNamePlate.ts', './SceneUiUtil.ts', './Rtk14HudBuilder.ts', './Rtk14UiTheme.ts', './Rtk14UiTextures.ts', './StrategyHud.ts', './InfoBoxText.ts', './UiExclusivePresenter.ts'], function (exports) {
  var _applyDecoratedDescriptor, _inheritsLoose, _createForOfIteratorHelperLoose, _initializerDefineProperty, _assertThisInitialized, _asyncToGenerator, _regeneratorRuntime, cclegacy, _decorator, Label, Node, director, Director, Layers, UITransform, Graphics, Color, Vec3, Component, GameBootstrap, WorldId, loadUiStrings, generateWorldHexMap, HOME_MIN_HEXES, hexKey, CityPanel, CommandPanel, GeneralList, buildDomesticConfirmPanel, createDomesticScroll, clearScrollContent, layoutScrollColumn, buildStartSetupOverlay, bindSetupScrollClicks, formatShownRateLine, shouldApplyMapPan, zoomRootPosition, touchDistance, touchMidpoint, pinchZoomFactor, wheelZoomFactorFromScrollY, applyZoomFactor, wheelZoomFactorFromDomDeltaY, lookupCityAtPixel, applyCityLabelLayout, paintCityNamePlates, ensureCityLabel, buildCityRenderList, WORLD_HEX_SIZE, paintSeaBackdrop, SEA_FILL, paintSeaHexes, coastalSeaHexes, paintUnownedLand, paintDesertLand, paintMountainLand, paintRoadTiles, paintCityTerritory, paintCityCornerOrnaments, clusterOutlineFromTokens, CLUSTER_OUTLINE_SELECTED, paintClusterOutlineTriple, CITY_LABEL_FONT_MIN, CITY_LABEL_FONT_BASE, ensurePanelButton, ensureLabel, ensureCanvasCamera, RTK_HUD, styleCircularProceedButton, styleMenuSlatButton, paintDomesticChrome, refreshPlayerCardLabels, ensureLeftMenuSpine, ensureWatermarkTitle, rtkColor, RTK14, countAppliedUiSprites, preloadRtk14UiTextures, styleCommandRailSlot, COMMAND_RAIL_SLOTS, pointHitsNested, refreshCityContextActions, refreshCityContextCard, ensurePanelCloseButton, buildStrategyFactionCard, buildAdviceLogTabBar, buildCityContextCard, buildMinimapHud, buildStubOverlayPanel, STRATEGY_HUD, resolveUiTextInset, UI_TEXT_INSET, UI_TEXT_INSET_MIN, UiExclusivePresenter;
  return {
    setters: [function (module) {
      _applyDecoratedDescriptor = module.applyDecoratedDescriptor;
      _inheritsLoose = module.inheritsLoose;
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
      _initializerDefineProperty = module.initializerDefineProperty;
      _assertThisInitialized = module.assertThisInitialized;
      _asyncToGenerator = module.asyncToGenerator;
      _regeneratorRuntime = module.regeneratorRuntime;
    }, function (module) {
      cclegacy = module.cclegacy;
      _decorator = module._decorator;
      Label = module.Label;
      Node = module.Node;
      director = module.director;
      Director = module.Director;
      Layers = module.Layers;
      UITransform = module.UITransform;
      Graphics = module.Graphics;
      Color = module.Color;
      Vec3 = module.Vec3;
      Component = module.Component;
    }, function (module) {
      GameBootstrap = module.GameBootstrap;
    }, function (module) {
      WorldId = module.WorldId;
    }, function (module) {
      loadUiStrings = module.loadUiStrings;
    }, function (module) {
      generateWorldHexMap = module.generateWorldHexMap;
      HOME_MIN_HEXES = module.HOME_MIN_HEXES;
    }, function (module) {
      hexKey = module.hexKey;
    }, function (module) {
      CityPanel = module.CityPanel;
    }, function (module) {
      CommandPanel = module.CommandPanel;
    }, function (module) {
      GeneralList = module.GeneralList;
    }, function (module) {
      buildDomesticConfirmPanel = module.buildDomesticConfirmPanel;
    }, function (module) {
      createDomesticScroll = module.createDomesticScroll;
      clearScrollContent = module.clearScrollContent;
      layoutScrollColumn = module.layoutScrollColumn;
    }, function (module) {
      buildStartSetupOverlay = module.buildStartSetupOverlay;
      bindSetupScrollClicks = module.bindSetupScrollClicks;
    }, function (module) {
      formatShownRateLine = module.formatShownRateLine;
    }, function (module) {
      shouldApplyMapPan = module.shouldApplyMapPan;
    }, function (module) {
      zoomRootPosition = module.zoomRootPosition;
      touchDistance = module.touchDistance;
      touchMidpoint = module.touchMidpoint;
      pinchZoomFactor = module.pinchZoomFactor;
      wheelZoomFactorFromScrollY = module.wheelZoomFactorFromScrollY;
      applyZoomFactor = module.applyZoomFactor;
      wheelZoomFactorFromDomDeltaY = module.wheelZoomFactorFromDomDeltaY;
    }, function (module) {
      lookupCityAtPixel = module.lookupCityAtPixel;
      applyCityLabelLayout = module.applyCityLabelLayout;
      paintCityNamePlates = module.paintCityNamePlates;
      ensureCityLabel = module.ensureCityLabel;
      buildCityRenderList = module.buildCityRenderList;
      WORLD_HEX_SIZE = module.WORLD_HEX_SIZE;
      paintSeaBackdrop = module.paintSeaBackdrop;
      SEA_FILL = module.SEA_FILL;
      paintSeaHexes = module.paintSeaHexes;
      coastalSeaHexes = module.coastalSeaHexes;
      paintUnownedLand = module.paintUnownedLand;
      paintDesertLand = module.paintDesertLand;
      paintMountainLand = module.paintMountainLand;
      paintRoadTiles = module.paintRoadTiles;
      paintCityTerritory = module.paintCityTerritory;
      paintCityCornerOrnaments = module.paintCityCornerOrnaments;
      clusterOutlineFromTokens = module.clusterOutlineFromTokens;
      CLUSTER_OUTLINE_SELECTED = module.CLUSTER_OUTLINE_SELECTED;
      paintClusterOutlineTriple = module.paintClusterOutlineTriple;
    }, function (module) {
      CITY_LABEL_FONT_MIN = module.CITY_LABEL_FONT_MIN;
      CITY_LABEL_FONT_BASE = module.CITY_LABEL_FONT_BASE;
    }, function (module) {
      ensurePanelButton = module.ensurePanelButton;
      ensureLabel = module.ensureLabel;
      ensureCanvasCamera = module.ensureCanvasCamera;
    }, function (module) {
      RTK_HUD = module.RTK_HUD;
      styleCircularProceedButton = module.styleCircularProceedButton;
      styleMenuSlatButton = module.styleMenuSlatButton;
      paintDomesticChrome = module.paintDomesticChrome;
      refreshPlayerCardLabels = module.refreshPlayerCardLabels;
      ensureLeftMenuSpine = module.ensureLeftMenuSpine;
    }, function (module) {
      ensureWatermarkTitle = module.ensureWatermarkTitle;
      rtkColor = module.rtkColor;
      RTK14 = module.RTK14;
    }, function (module) {
      countAppliedUiSprites = module.countAppliedUiSprites;
      preloadRtk14UiTextures = module.preloadRtk14UiTextures;
    }, function (module) {
      styleCommandRailSlot = module.styleCommandRailSlot;
      COMMAND_RAIL_SLOTS = module.COMMAND_RAIL_SLOTS;
      pointHitsNested = module.pointHitsNested;
      refreshCityContextActions = module.refreshCityContextActions;
      refreshCityContextCard = module.refreshCityContextCard;
      ensurePanelCloseButton = module.ensurePanelCloseButton;
      buildStrategyFactionCard = module.buildStrategyFactionCard;
      buildAdviceLogTabBar = module.buildAdviceLogTabBar;
      buildCityContextCard = module.buildCityContextCard;
      buildMinimapHud = module.buildMinimapHud;
      buildStubOverlayPanel = module.buildStubOverlayPanel;
      STRATEGY_HUD = module.STRATEGY_HUD;
    }, function (module) {
      resolveUiTextInset = module.resolveUiTextInset;
      UI_TEXT_INSET = module.UI_TEXT_INSET;
      UI_TEXT_INSET_MIN = module.UI_TEXT_INSET_MIN;
    }, function (module) {
      UiExclusivePresenter = module.UiExclusivePresenter;
    }],
    execute: function () {
      var _dec, _dec2, _dec3, _dec4, _dec5, _dec6, _class, _class2, _descriptor, _descriptor2, _descriptor3, _descriptor4, _descriptor5, _class3;
      cclegacy._RF.push({}, "06260/Xuc1Ijp9NbeWgIfP6", "MapScene", undefined);
      var ccclass = _decorator.ccclass,
        property = _decorator.property;
      /** Left HUD control stack — all slots share the same X (no arc offset). */
      /** Keep button fully inside 1280×720 canvas (−640..640) for reliable hit-tests. */
      var LEFT_STACK_X = RTK_HUD.menuX;
      var LEFT_STACK_TOP_Y = RTK_HUD.menuTopY;
      var LEFT_STACK_GAP = RTK_HUD.menuGap;
      var LEFT_BTN_W = RTK_HUD.menuW;
      var LEFT_BTN_H = RTK_HUD.menuH;
      /**
       * Domestic panel geometry (panel-local, origin = panel center).
       * Three independent zones: frame inset | leftRail | bodyText (no overlap).
       */
      var DOM_PANEL_W = 680;
      var DOM_PANEL_H = 520;
      var DOM_BORDER_INSET = Math.max(10, UI_TEXT_INSET_MIN);
      var DOM_RAIL_W = 110;
      var DOM_RAIL_GAP = 14;
      var DOM_BTN_H = 26;
      /** leftRail center X: inside frame, button fully clear of silver border. */
      var DOM_LEFT_X = -DOM_PANEL_W / 2 + DOM_BORDER_INSET + DOM_RAIL_W / 2;
      /** bodyText left edge: rail right + gap. */
      var DOM_BODY_LEFT = DOM_LEFT_X + DOM_RAIL_W / 2 + DOM_RAIL_GAP;

      /**
       * Main map scene: world hex territories, pan, city select → domestic UI.
       */
      var MapScene = exports('MapScene', (_dec = ccclass('MapScene'), _dec2 = property(Label), _dec3 = property(Node), _dec4 = property(CityPanel), _dec5 = property(GeneralList), _dec6 = property(CommandPanel), _dec(_class = (_class2 = (_class3 = /*#__PURE__*/function (_Component) {
        _inheritsLoose(MapScene, _Component);
        function MapScene() {
          var _this;
          for (var _len = arguments.length, args = new Array(_len), _key = 0; _key < _len; _key++) {
            args[_key] = arguments[_key];
          }
          _this = _Component.call.apply(_Component, [this].concat(args)) || this;
          _initializerDefineProperty(_this, "turnLabel", _descriptor, _assertThisInitialized(_this));
          _initializerDefineProperty(_this, "mapRoot", _descriptor2, _assertThisInitialized(_this));
          /**
           * Legacy editor panel hooks — scenes are empty shells; runtime HUD owns UI.
           * Kept optional for Creator Inspector compatibility; always null in shipped builds.
           */
          _initializerDefineProperty(_this, "cityPanel", _descriptor3, _assertThisInitialized(_this));
          _initializerDefineProperty(_this, "generalList", _descriptor4, _assertThisInitialized(_this));
          _initializerDefineProperty(_this, "commandPanel", _descriptor5, _assertThisInitialized(_this));
          _this.saveButton = null;
          _this.newGameButton = null;
          _this.endingActive = false;
          _this.session = null;
          _this.strings = null;
          _this.turnPrefix = '턴 ';
          _this.endTurnLabel = '진행';
          _this.statusLabel = null;
          _this.selectSummaryLabel = null;
          _this.playerCardTurnLabel = null;
          _this.playerCardLordLabel = null;
          _this.playerCardOrdersLabel = null;
          _this.playerCardRankLabel = null;
          _this.playerCardGoldLabel = null;
          _this.playerCardFoodLabel = null;
          _this.playerCardRoot = null;
          _this.adviceBarRoot = null;
          _this.adviceLogTabs = null;
          _this.cityContextCard = null;
          _this.minimapHud = null;
          _this.logRailButton = null;
          _this.stubOverlay = null;
          _this.domesticConfirm = null;
          _this.startSetupOverlay = null;
          _this.setupCityHighlight = null;
          _this.officerPickSortKey = 'force';
          _this.officerPickAscending = false;
          _this.pendingConfirmType = null;
          _this.adviceExpandButton = null;
          _this.domesticCloseButton = null;
          _this.adviceText = '';
          _this.logLines = [];
          _this.menuSpine = null;
          /** Context / Domestic / Stub — at most one active. */
          _this.exclusiveUi = null;
          _this.mode = 'map';
          _this.worldMap = null;
          _this.cityRenders = [];
          _this.hexLayer = null;
          _this.labelLayer = null;
          _this.highlightLayer = null;
          _this.mapHud = null;
          _this.domesticRoot = null;
          _this.domesticBody = null;
          _this.domesticTitle = null;
          _this.domesticQueueLabel = null;
          _this.domesticHintLabel = null;
          _this.endTurnButton = null;
          _this.enterCityButton = null;
          /** Non-owned city action stack (전행/외교/인재영입/정보). */
          _this.foreignActionRoot = null;
          _this.foreignActionButtons = [];
          /** Highlighted officer for next domestic enqueue (null → first garrison). */
          _this.selectedOfficerCode = null;
          /** Local pending queue before 확정 (duplicates allowed). */
          _this.pendingDomestic = [];
          _this.enterCityEnabled = false;
          _this.dragMoved = false;
          /** True only between TOUCH/MOUSE down and up — hover must not pan. */
          _this.mapPointerDown = false;
          _this.lastTouch = new Vec3();
          _this.mapScale = 1;
          /** Two-finger pinch active — suppress single-finger pan. */
          _this.mapPinching = false;
          _this.pinchLastDist = 0;
          _this.pinchLastMid = {
            x: 0,
            y: 0
          };
          /** Detach DOM pointer bridge (web-desktop mouse path). */
          _this.domHudCleanup = null;
          _this.domPointerDown = false;
          _this.domDragMoved = false;
          _this.domLastClient = {
            x: 0,
            y: 0
          };
          return _this;
        }
        var _proto = MapScene.prototype;
        _proto.onLoad = /*#__PURE__*/function () {
          var _onLoad = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee() {
            var _this2 = this,
              _this$adviceBarRoot;
            var texStatus, card, advice, _iterator, _step, btn, _this$minimapHud$root, miniTitle, sumUt, mapUt, hudUt;
            return _regeneratorRuntime().wrap(function _callee$(_context) {
              while (1) switch (_context.prev = _context.next) {
                case 0:
                  this.node.layer = Layers.Enum.UI_2D;
                  ensureCanvasCamera(this.node, new Color(12, 28, 36, 255));

                  // Load self-made UI SpriteFrames before HUD paint (Graphics fallback if missing).
                  _context.next = 4;
                  return preloadRtk14UiTextures();
                case 4:
                  texStatus = _context.sent;
                  console.log('[MapScene] Rtk14 UI textures', texStatus);

                  // Strategy faction card (thick frame / portrait ring / resource icons — OSS-inspired, no KOEI).
                  card = buildStrategyFactionCard(this.node);
                  this.playerCardRoot = card.root;
                  this.playerCardTurnLabel = card.turnLabel;
                  this.playerCardLordLabel = card.lordLabel;
                  this.playerCardOrdersLabel = card.ordersLabel;
                  this.playerCardRankLabel = card.rankLabel;
                  this.playerCardGoldLabel = card.goldLabel;
                  this.playerCardFoodLabel = card.foodLabel;
                  // Keep TurnLabel name for pc_runtime_verify probes.
                  if (!this.turnLabel) {
                    this.turnLabel = ensureLabel(this.node, 'TurnLabel', '턴 -', 300, 22);
                  }
                  this.turnLabel.node.setPosition(RTK_HUD.cardX + 40, RTK_HUD.cardY + 55, 0);
                  this.turnLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
                  this.turnLabel.node.active = false; // mirrored into player card date line
                  advice = buildAdviceLogTabBar(this.node, '맵 로딩…');
                  this.adviceLogTabs = advice;
                  this.adviceBarRoot = advice.root;
                  this.statusLabel = advice.bodyLabel;
                  this.adviceText = '맵 로딩…';
                  this.statusLabel.node.name = 'AdviceText';
                  this.bindControlButton(advice.adviceTab, function () {
                    return _this2.setAdviceLogTab('advice');
                  });
                  this.bindControlButton(advice.logTab, function () {
                    return _this2.setAdviceLogTab('log');
                  });
                  this.cityContextCard = buildCityContextCard(this.node);
                  this.bindControlButton(this.cityContextCard.closeButton, function () {
                    var _this2$session, _this2$exclusiveUi;
                    (_this2$session = _this2.session) == null || _this2$session.selectCity(null);
                    (_this2$exclusiveUi = _this2.exclusiveUi) == null || _this2$exclusiveUi.closeAll();
                    refreshCityContextActions(_this2.cityContextCard, 'none');
                    refreshCityContextCard(_this2.cityContextCard, null);
                    _this2.refreshSelectSummary();
                    _this2.paintSelectionHighlight();
                  });
                  // In-panel action row (visible near selection) — same handlers as left rail.
                  for (_iterator = _createForOfIteratorHelperLoose(this.cityContextCard.ownedActionButtons); !(_step = _iterator()).done;) {
                    btn = _step.value;
                    this.bindControlButton(btn, function () {
                      return _this2.onEnterCityClicked();
                    });
                  }
                  MapScene.FOREIGN_ACTIONS.forEach(function (action, i) {
                    var _this2$cityContextCar;
                    var btn = (_this2$cityContextCar = _this2.cityContextCard) == null ? void 0 : _this2$cityContextCar.foreignActionButtons[i];
                    if (btn) {
                      _this2.bindControlButton(btn, function () {
                        return _this2.onForeignCityAction(action);
                      });
                    }
                  });
                  this.minimapHud = buildMinimapHud(this.node);
                  if (this.minimapHud) {
                    miniTitle = (_this$minimapHud$root = this.minimapHud.root.getChildByName('MiniTitle')) == null ? void 0 : _this$minimapHud$root.getComponent(Label); // Title refreshed after strings load; placeholder until then.
                    if (miniTitle) {
                      miniTitle.string = '전황';
                    }
                  }
                  this.stubOverlay = buildStubOverlayPanel(this.node, 'StubOverlay');
                  this.bindControlButton(this.stubOverlay.closeButton, function () {
                    return _this2.hideStubOverlay();
                  });
                  this.domesticConfirm = buildDomesticConfirmPanel(this.node, 'DomesticConfirm');
                  this.bindControlButton(this.domesticConfirm.proceedButton, function () {
                    void _this2.onDomesticConfirmProceed();
                  });
                  this.bindControlButton(this.domesticConfirm.cancelButton, function () {
                    var _this2$domesticConfir;
                    (_this2$domesticConfir = _this2.domesticConfirm) == null || _this2$domesticConfir.hide();
                    _this2.pendingConfirmType = null;
                  });
                  this.startSetupOverlay = buildStartSetupOverlay(this.node, 'StartSetupOverlay');
                  this.bindStartSetupChrome();
                  this.exclusiveUi = new UiExclusivePresenter({
                    showContext: function showContext(visible) {
                      if (!_this2.cityContextCard) {
                        return;
                      }
                      if (!visible) {
                        _this2.cityContextCard.root.active = false;
                        // Do not clear action children — refreshSelectSummary restores mode on re-open.
                        return;
                      }
                      // Visibility alone — content + action row filled by refreshSelectSummary.
                      _this2.cityContextCard.root.active = true;
                      _this2.cityContextCard.actionRoot.setSiblingIndex(_this2.cityContextCard.root.children.length - 1);
                      _this2.cityContextCard.closeButton.setSiblingIndex(_this2.cityContextCard.root.children.length - 1);
                    },
                    showDomestic: function showDomestic(visible) {
                      if (_this2.domesticRoot) {
                        _this2.domesticRoot.active = visible;
                      }
                    },
                    showStub: function showStub(visible) {
                      if (!_this2.stubOverlay) {
                        return;
                      }
                      if (visible) {
                        _this2.stubOverlay.root.active = true;
                        _this2.stubOverlay.root.setSiblingIndex(_this2.node.children.length - 1);
                      } else {
                        _this2.stubOverlay.root.active = false;
                      }
                    }
                  });
                  this.adviceExpandButton = ensurePanelButton((_this$adviceBarRoot = this.adviceBarRoot) != null ? _this$adviceBarRoot : this.node, 'AdviceExpandButton', '…', 0, 22, 18);
                  if (this.adviceBarRoot) {
                    this.adviceExpandButton.setPosition(STRATEGY_HUD.tabBarW / 2 - 40, 0, 0);
                  }
                  this.bindControlButton(this.adviceExpandButton, function () {
                    return _this2.openAdviceExpand();
                  });

                  // Legacy SelectSummary kept for probes; visuals live on CityContextCard.
                  this.selectSummaryLabel = ensureLabel(this.node, 'SelectSummary', '', -220, 14);
                  this.selectSummaryLabel.node.setPosition(RTK_HUD.cardX + 20, RTK_HUD.cardY - 70, 0);
                  this.selectSummaryLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
                  sumUt = this.selectSummaryLabel.node.getComponent(UITransform);
                  if (sumUt) {
                    sumUt.setContentSize(360, 22);
                    sumUt.setAnchorPoint(0, 0.5);
                  }
                  this.selectSummaryLabel.color = rtkColor(RTK14.ink, 0);
                  this.selectSummaryLabel.node.active = false;

                  // Map body first — HUD must be created AFTER so it wins hit-tests.
                  if (!this.mapRoot) {
                    this.mapRoot = this.ensureChild('MapRoot');
                    this.mapRoot.setPosition(80, 0, 0);
                  }
                  this.mapRoot.layer = Layers.Enum.UI_2D;
                  mapUt = this.mapRoot.getComponent(UITransform);
                  if (!mapUt) {
                    mapUt = this.mapRoot.addComponent(UITransform);
                  }
                  mapUt.setContentSize(9000, 9000);
                  this.hexLayer = this.ensureMapChild('HexLayer');
                  this.labelLayer = this.ensureMapChild('LabelLayer');
                  this.highlightLayer = this.ensureMapChild('HighlightLayer');
                  this.mapHud = this.ensureChild('MapHud');
                  this.mapHud.layer = Layers.Enum.UI_2D;
                  hudUt = this.mapHud.getComponent(UITransform);
                  if (!hudUt) {
                    hudUt = this.mapHud.addComponent(UITransform);
                  }
                  // Hud itself should not steal hits; children buttons keep their own hit boxes.
                  hudUt.setContentSize(1, 1);
                  this.menuSpine = ensureLeftMenuSpine(this.node);
                  this.bindMapPan();
                  this.buildMapHudButtons();
                  this.buildDomesticPanel();
                  this.raiseOverlayNodes();

                  // Re-apply after buttons exist so TexBg sprites sit under labels.
                  styleCircularProceedButton(this.endTurnButton, this.endTurnLabel);
                  this.layoutLeftControlStack();
                  console.log('[MapScene] Strategy HUD sprite count', countAppliedUiSprites(this.node));
                  if (!GameBootstrap.session) {
                    _context.next = 76;
                    break;
                  }
                  _context.next = 74;
                  return this.bindSession(GameBootstrap.session);
                case 74:
                  _context.next = 77;
                  break;
                case 76:
                  if (this.statusLabel) {
                    this.statusLabel.string = '세션 없음 — 세계 선택부터 다시 시작하세요';
                  }
                case 77:
                case "end":
                  return _context.stop();
              }
            }, _callee, this);
          }));
          function onLoad() {
            return _onLoad.apply(this, arguments);
          }
          return onLoad;
        }();
        _proto.ensureChild = function ensureChild(name) {
          var child = this.node.getChildByName(name);
          if (!child) {
            child = new Node(name);
            this.node.addChild(child);
          }
          return child;
        };
        _proto.ensureMapChild = function ensureMapChild(name) {
          var root = this.mapRoot;
          var child = root.getChildByName(name);
          if (!child) {
            child = new Node(name);
            root.addChild(child);
          }
          child.layer = Layers.Enum.UI_2D;
          if (!child.getComponent(UITransform)) {
            child.addComponent(UITransform).setContentSize(9000, 9000);
          }
          return child;
        }

        /**
         * All control buttons live on Canvas (not under MapRoot) in a left vertical stack.
         * EnterCity used to sit under MapHud created *before* MapRoot, so the 4000² map
         * swallowed TOUCH_END — that made 도시 진입 appear dead.
         */;
        _proto.buildMapHudButtons = function buildMapHudButtons() {
          var _this$mapHud,
            _this3 = this;
          this.endTurnButton = ensurePanelButton(this.node, 'EndTurnButton', this.endTurnLabel, 0, RTK_HUD.proceedR * 2, RTK_HUD.proceedR * 2);
          styleCircularProceedButton(this.endTurnButton, this.endTurnLabel);
          this.endTurnButton.setPosition(RTK_HUD.proceedX, RTK_HUD.proceedY, 0);
          this.enterCityButton = ensurePanelButton(this.node, 'EnterCityButton', '임면', 0, LEFT_BTN_W, LEFT_BTN_H);
          styleCommandRailSlot(this.enterCityButton, '임면', COMMAND_RAIL_SLOTS[0].icon, true, true);

          // Remove legacy button under MapHud if a previous build left it there.
          var legacy = (_this$mapHud = this.mapHud) == null ? void 0 : _this$mapHud.getChildByName('EnterCityButton');
          if (legacy) {
            legacy.removeFromParent();
            legacy.destroy();
          }
          this.bindControlButton(this.enterCityButton, function () {
            return _this3.onEnterCityClicked();
          });
          this.bindControlButton(this.endTurnButton, function () {
            return void _this3.onEndTurnClicked();
          });

          // Hide legacy top-right bar — 저장/새로시작은 좌측 레일(로그 아래)에 둔다.
          var topBar = this.node.getChildByName('TopActionBar');
          if (topBar) {
            topBar.active = false;
          }
          this.saveButton = ensurePanelButton(this.node, 'SaveButton', '저장하기', 0, LEFT_BTN_W, LEFT_BTN_H);
          styleMenuSlatButton(this.saveButton, '저장하기', LEFT_BTN_W, LEFT_BTN_H, false);
          this.bindControlButton(this.saveButton, function () {
            return _this3.onSaveClicked();
          });
          this.newGameButton = ensurePanelButton(this.node, 'NewGameButton', '새로 시작하기', 0, LEFT_BTN_W, LEFT_BTN_H);
          styleMenuSlatButton(this.newGameButton, '새로 시작하기', LEFT_BTN_W, LEFT_BTN_H, true);
          this.bindControlButton(this.newGameButton, function () {
            return _this3.onNewGameClicked();
          });
          this.buildForeignCityMenu();
          this.layoutLeftControlStack();
          this.bindCanvasHudBridge();
          this.bindDomPointerBridge();
        }

        /** Place 저장하기 / 새로 시작하기 on the left rail under 로그. */;
        _proto.layoutSessionActionButtons = function layoutSessionActionButtons() {
          var _this4 = this,
            _this$strings$map$sav,
            _this$strings,
            _this$strings$map$new,
            _this$strings2;
          var place = function place(btn, index, label, selected) {
            if (!btn) {
              return;
            }
            var y = LEFT_STACK_TOP_Y - index * LEFT_STACK_GAP;
            btn.setPosition(LEFT_STACK_X, y, 0);
            btn.active = _this4.mode === 'map' || _this4.mode === 'domestic';
            var ut = btn.getComponent(UITransform);
            if (ut) {
              ut.setContentSize(LEFT_BTN_W, LEFT_BTN_H);
              ut.setAnchorPoint(0.5, 0.5);
            }
            styleMenuSlatButton(btn, label, LEFT_BTN_W, LEFT_BTN_H, selected);
            btn.setSiblingIndex(_this4.node.children.length - 1);
          };
          place(this.saveButton, 6, (_this$strings$map$sav = (_this$strings = this.strings) == null ? void 0 : _this$strings.map.save) != null ? _this$strings$map$sav : '저장하기', false);
          place(this.newGameButton, 7, (_this$strings$map$new = (_this$strings2 = this.strings) == null ? void 0 : _this$strings2.map.newGame) != null ? _this$strings$map$new : '새로 시작하기', true);
        }

        /**
         * Left command rail: appoint + 4 foreign actions + log (6 slots).
         * Always visible in map mode; disabled slots are dimmed (VibeWars toolbar feel).
         */;
        _proto.buildForeignCityMenu = function buildForeignCityMenu() {
          var _this5 = this;
          this.foreignActionRoot = this.ensureChild('ForeignCityMenu');
          this.foreignActionRoot.layer = Layers.Enum.UI_2D;
          this.foreignActionRoot.active = true;
          var ut = this.foreignActionRoot.getComponent(UITransform);
          if (!ut) {
            ut = this.foreignActionRoot.addComponent(UITransform);
          }
          ut.setContentSize(1, 1);
          this.foreignActionButtons = [];
          MapScene.FOREIGN_ACTIONS.forEach(function (action, i) {
            var slot = COMMAND_RAIL_SLOTS[i + 1];
            var btn = ensurePanelButton(_this5.foreignActionRoot, "ForeignAction_" + action, slot.label, 0, LEFT_BTN_W, LEFT_BTN_H);
            styleCommandRailSlot(btn, slot.label, slot.icon, false, false);
            _this5.bindControlButton(btn, function () {
              return _this5.onForeignCityAction(action);
            });
            _this5.foreignActionButtons.push(btn);
          });
          this.logRailButton = ensurePanelButton(this.node, 'LogRailButton', '로그', 0, LEFT_BTN_W, LEFT_BTN_H);
          var logSlot = COMMAND_RAIL_SLOTS[5];
          styleCommandRailSlot(this.logRailButton, logSlot.label, logSlot.icon, false, true);
          this.bindControlButton(this.logRailButton, function () {
            return _this5.setAdviceLogTab('log');
          });
        };
        _proto.onDestroy = function onDestroy() {
          this.unbindDomPointerBridge();
        }

        /**
         * Canvas-level mouse/touch up — last-resort HUD routing when the engine
         * hit-tests MapRoot instead of the left-stack buttons.
         */;
        _proto.bindCanvasHudBridge = function bindCanvasHudBridge() {
          var _this6 = this,
            _MOUSE_UP;
          var onUp = function onUp(e) {
            _this6.tryHandleHudPointer(e);
          };
          this.node.off(Node.EventType.TOUCH_END);
          this.node.on(Node.EventType.TOUCH_END, onUp, this);
          var mouseUp = (_MOUSE_UP = Node.EventType.MOUSE_UP) != null ? _MOUSE_UP : 'mouse-up';
          this.node.off(mouseUp);
          this.node.on(mouseUp, onUp, this);
        }

        /**
         * Direct DOM pointer bridge for PC web-desktop.
         * Creator's cut engine often never delivers node MOUSE_* to HUD/MapRoot;
         * Playwright + real mouse both go through #GameCanvas DOM events.
         * Pan only while primary button is held — hover/mousemove alone must not move MapRoot.
         */;
        _proto.bindDomPointerBridge = function bindDomPointerBridge() {
          var _this7 = this;
          this.unbindDomPointerBridge();
          var doc = globalThis.document;
          if (!doc) {
            return;
          }
          var el = doc.getElementById('GameCanvas');
          if (!el) {
            return;
          }
          var clientToLocal = function clientToLocal(clientX, clientY) {
            var _canvasUt$contentSize, _canvasUt$contentSize2;
            var rect = el.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) {
              return null;
            }
            var canvasUt = _this7.node.getComponent(UITransform);
            var designW = (_canvasUt$contentSize = canvasUt == null ? void 0 : canvasUt.contentSize.width) != null ? _canvasUt$contentSize : 1280;
            var designH = (_canvasUt$contentSize2 = canvasUt == null ? void 0 : canvasUt.contentSize.height) != null ? _canvasUt$contentSize2 : 720;
            return {
              x: ((clientX - rect.left) / rect.width - 0.5) * designW,
              y: (0.5 - (clientY - rect.top) / rect.height) * designH
            };
          };
          var endDomPress = function endDomPress() {
            _this7.domPointerDown = false;
          };
          var onDown = function onDown(ev) {
            // Primary button only (ignore RMB/MMB).
            if (typeof ev.button === 'number' && ev.button !== 0) {
              return;
            }
            if (_this7.mode !== 'map' && _this7.mode !== 'domestic') {
              return;
            }
            _this7.domPointerDown = true;
            _this7.domDragMoved = false;
            _this7.domLastClient = {
              x: ev.clientX,
              y: ev.clientY
            };
          };
          var onMove = function onMove(ev) {
            var _this7$cityContextCar, _this7$cityContextCar2;
            if (_this7.mode !== 'map' || !_this7.mapRoot) {
              return;
            }
            // Hover must never pan. Also drop stale press if button was released off-canvas.
            if (!shouldApplyMapPan(_this7.domPointerDown, ev.buttons)) {
              if (_this7.domPointerDown && (ev.buttons & 1) === 0) {
                endDomPress();
              }
              _this7.domLastClient = {
                x: ev.clientX,
                y: ev.clientY
              };
              return;
            }
            var dx = ev.clientX - _this7.domLastClient.x;
            var dy = _this7.domLastClient.y - ev.clientY; // DOM y down → canvas y up
            if (Math.abs(dx) + Math.abs(dy) > 4) {
              _this7.domDragMoved = true;
            }
            // Only pan when press did not start on HUD (checked via last local).
            var local = clientToLocal(_this7.domLastClient.x, _this7.domLastClient.y);
            if (local && (_this7.pointHitsButton(_this7.enterCityButton, local) || _this7.pointHitsButton(_this7.endTurnButton, local) || _this7.pointHitsButton(_this7.saveButton, local) || _this7.pointHitsButton(_this7.newGameButton, local) || _this7.pointHitsButton(_this7.logRailButton, local) || _this7.pointHitsForeignAction(local) || _this7.pointHitsContextAction(local) || _this7.pointHitsAdviceTabs(local) || pointHitsNested((_this7$cityContextCar = (_this7$cityContextCar2 = _this7.cityContextCard) == null ? void 0 : _this7$cityContextCar2.closeButton) != null ? _this7$cityContextCar : null, local))) {
              _this7.domLastClient = {
                x: ev.clientX,
                y: ev.clientY
              };
              return;
            }
            if (_this7.domDragMoved) {
              var _canvasUt$contentSize3, _canvasUt$contentSize4;
              var rect = el.getBoundingClientRect();
              var canvasUt = _this7.node.getComponent(UITransform);
              var designW = (_canvasUt$contentSize3 = canvasUt == null ? void 0 : canvasUt.contentSize.width) != null ? _canvasUt$contentSize3 : 1280;
              var designH = (_canvasUt$contentSize4 = canvasUt == null ? void 0 : canvasUt.contentSize.height) != null ? _canvasUt$contentSize4 : 720;
              var worldDx = dx / rect.width * designW;
              var worldDy = dy / rect.height * designH;
              var pos = _this7.mapRoot.position;
              _this7.mapRoot.setPosition(pos.x + worldDx, pos.y + worldDy, pos.z);
            }
            _this7.domLastClient = {
              x: ev.clientX,
              y: ev.clientY
            };
          };
          var onUp = function onUp(ev) {
            var wasDown = _this7.domPointerDown;
            var dragged = _this7.domDragMoved;
            endDomPress();
            if (!wasDown) {
              return;
            }
            var local = clientToLocal(ev.clientX, ev.clientY);
            if (!local) {
              return;
            }
            // Reuse canvas HUD routing (stub X, domestic X, rail, advice expand…).
            var fakeEv = {
              getUILocation: function getUILocation() {
                var _ut$contentSize$width, _ut$contentSize$heigh;
                var ut = _this7.node.getComponent(UITransform);
                var w = (_ut$contentSize$width = ut == null ? void 0 : ut.contentSize.width) != null ? _ut$contentSize$width : 1280;
                var h = (_ut$contentSize$heigh = ut == null ? void 0 : ut.contentSize.height) != null ? _ut$contentSize$heigh : 720;
                return {
                  x: local.x + w / 2,
                  y: local.y + h / 2
                };
              }
            };
            if (_this7.tryHandleHudPointer(fakeEv)) {
              return;
            }
            if (_this7.mode !== 'map' || dragged) {
              return;
            }
            _this7.selectCityAtCanvasLocal(local.x, local.y);
          };
          var onLeave = function onLeave() {
            endDomPress();
          };
          var onWheel = function onWheel(ev) {
            if (_this7.mode !== 'map' || !_this7.mapRoot) {
              return;
            }
            var local = clientToLocal(ev.clientX, ev.clientY);
            if (!local) {
              return;
            }
            // Prefer deltaY; fall back to deltaX for shift-wheel trackpads.
            var delta = ev.deltaY || ev.deltaX;
            var factor = wheelZoomFactorFromDomDeltaY(delta);
            if (factor === 1) {
              return;
            }
            ev.preventDefault();
            _this7.applyMapZoomAt(factor, local.x, local.y);
          };
          el.addEventListener('mousedown', onDown);
          el.addEventListener('mousemove', onMove);
          el.addEventListener('mouseup', onUp);
          el.addEventListener('pointerup', onUp);
          el.addEventListener('mouseleave', onLeave);
          el.addEventListener('wheel', onWheel, {
            passive: false
          });
          this.domHudCleanup = function () {
            el.removeEventListener('mousedown', onDown);
            el.removeEventListener('mousemove', onMove);
            el.removeEventListener('mouseup', onUp);
            el.removeEventListener('pointerup', onUp);
            el.removeEventListener('mouseleave', onLeave);
            el.removeEventListener('wheel', onWheel);
          };
        };
        _proto.unbindDomPointerBridge = function unbindDomPointerBridge() {
          if (this.domHudCleanup) {
            this.domHudCleanup();
            this.domHudCleanup = null;
          }
        };
        _proto.selectCityAtCanvasLocal = function selectCityAtCanvasLocal(localX, localY) {
          var _this$startSetupOverl, _this$cityContextCard, _this$cityContextCard2, _this$stubOverlay$roo, _this$stubOverlay, _this$cityContextCard3, _this$cityContextCard4, _this$session, _this$exclusiveUi;
          if (!this.worldMap || !this.mapRoot) {
            return;
          }
          // Taps on detail panels / left HUD must not clear selection via map miss.
          if ((_this$startSetupOverl = this.startSetupOverlay) != null && _this$startSetupOverl.root.active || pointHitsNested((_this$cityContextCard = (_this$cityContextCard2 = this.cityContextCard) == null ? void 0 : _this$cityContextCard2.root) != null ? _this$cityContextCard : null, {
            x: localX,
            y: localY
          }) || pointHitsNested((_this$stubOverlay$roo = (_this$stubOverlay = this.stubOverlay) == null ? void 0 : _this$stubOverlay.root) != null ? _this$stubOverlay$roo : null, {
            x: localX,
            y: localY
          }) || pointHitsNested(this.node.getChildByName('TopActionBar'), {
            x: localX,
            y: localY
          }) || this.pointHitsButton(this.enterCityButton, {
            x: localX,
            y: localY
          }) || this.pointHitsButton(this.endTurnButton, {
            x: localX,
            y: localY
          }) || this.pointHitsButton(this.saveButton, {
            x: localX,
            y: localY
          }) || this.pointHitsButton(this.newGameButton, {
            x: localX,
            y: localY
          }) || this.pointHitsButton(this.logRailButton, {
            x: localX,
            y: localY
          }) || this.pointHitsForeignAction({
            x: localX,
            y: localY
          }) || this.pointHitsContextAction({
            x: localX,
            y: localY
          }) || pointHitsNested((_this$cityContextCard3 = (_this$cityContextCard4 = this.cityContextCard) == null ? void 0 : _this$cityContextCard4.closeButton) != null ? _this$cityContextCard3 : null, {
            x: localX,
            y: localY
          })) {
            return;
          }
          var rootPos = this.mapRoot.position;
          var scale = this.mapRoot.scale.x || 1;
          var mapX = (localX - rootPos.x) / scale;
          var mapY = (localY - rootPos.y) / scale;
          var cityCode = lookupCityAtPixel(this.worldMap, mapX, mapY, WORLD_HEX_SIZE);
          if (cityCode) {
            this.onCityClicked(cityCode);
            return;
          }
          // Empty map tap: close detail panels + clear selection.
          (_this$session = this.session) == null || _this$session.selectCity(null);
          (_this$exclusiveUi = this.exclusiveUi) == null || _this$exclusiveUi.closeAll();
          refreshCityContextActions(this.cityContextCard, 'none');
          refreshCityContextCard(this.cityContextCard, null);
          this.refreshSelectSummary();
          this.paintSelectionHighlight();
        }

        /**
         * Touch + mouse on the button node.
         * web-desktop often delivers MOUSE_UP without TOUCH_END; MapRoot's giant
         * hit box can also steal the pointer — see tryHandleHudPointer.
         */;
        _proto.bindControlButton = function bindControlButton(btn, handler) {
          var _MOUSE_UP2, _MOUSE_DOWN;
          var run = function run() {
            handler();
          };
          btn.off(Node.EventType.TOUCH_END);
          btn.on(Node.EventType.TOUCH_END, run, this);
          var mouseUp = (_MOUSE_UP2 = Node.EventType.MOUSE_UP) != null ? _MOUSE_UP2 : 'mouse-up';
          var mouseDown = (_MOUSE_DOWN = Node.EventType.MOUSE_DOWN) != null ? _MOUSE_DOWN : 'mouse-down';
          btn.off(mouseUp);
          btn.on(mouseUp, run, this);
          btn.off(mouseDown);
          btn.on(mouseDown, function (e) {
            // Claim the press so MapRoot does not start a pan.
            if (e) {
              e.propagationStopped = true;
            }
          }, this);
        }

        /** Canvas-local point from Cocos UI location (bottom-left origin). */;
        _proto.uiToCanvasLocal = function uiToCanvasLocal(uiX, uiY) {
          var _canvasUt$contentSize5, _canvasUt$contentSize6;
          var canvasUt = this.node.getComponent(UITransform);
          var width = (_canvasUt$contentSize5 = canvasUt == null ? void 0 : canvasUt.contentSize.width) != null ? _canvasUt$contentSize5 : 1280;
          var height = (_canvasUt$contentSize6 = canvasUt == null ? void 0 : canvasUt.contentSize.height) != null ? _canvasUt$contentSize6 : 720;
          return {
            x: uiX - width / 2,
            y: uiY - height / 2
          };
        };
        _proto.pointHitsButton = function pointHitsButton(btn, local) {
          // Nested-aware hit (ForeignCityMenu children, etc.) — never use raw local pos only.
          return pointHitsNested(btn, local);
        }

        /** True when UI location sits on a map-mode left-stack control. */;
        _proto.isHudControlAt = function isHudControlAt(e) {
          var _this$stubOverlay2, _this$startSetupOverl2, _this$cityContextCard5, _this$cityContextCard6;
          if (this.mode !== 'map') {
            return this.mode === 'domestic' && this.pointHitsDomesticClose(e);
          }
          var loc = e.getUILocation();
          var local = this.uiToCanvasLocal(loc.x, loc.y);
          if ((_this$stubOverlay2 = this.stubOverlay) != null && _this$stubOverlay2.root.active && pointHitsNested(this.stubOverlay.root, local)) {
            return true;
          }
          if ((_this$startSetupOverl2 = this.startSetupOverlay) != null && _this$startSetupOverl2.root.active) {
            return true;
          }
          return this.pointHitsButton(this.enterCityButton, local) || this.pointHitsButton(this.endTurnButton, local) || this.pointHitsButton(this.saveButton, local) || this.pointHitsButton(this.newGameButton, local) || this.pointHitsButton(this.logRailButton, local) || this.pointHitsForeignAction(local) || this.pointHitsContextAction(local) || this.pointHitsAdviceTabs(local) || pointHitsNested(this.adviceExpandButton, local) || pointHitsNested((_this$cityContextCard5 = (_this$cityContextCard6 = this.cityContextCard) == null ? void 0 : _this$cityContextCard6.closeButton) != null ? _this$cityContextCard5 : null, local) || pointHitsNested(this.node.getChildByName('TopActionBar'), local);
        };
        _proto.pointHitsDomesticClose = function pointHitsDomesticClose(e) {
          var _this$domesticRoot;
          if (!this.domesticCloseButton || !((_this$domesticRoot = this.domesticRoot) != null && _this$domesticRoot.active)) {
            return false;
          }
          var loc = e.getUILocation();
          var local = this.uiToCanvasLocal(loc.x, loc.y);
          return pointHitsNested(this.domesticCloseButton, local);
        }

        /**
         * When MapRoot steals the pointer over the left HUD, route to the real button.
         * Invoke only on pointer-up (not start) to avoid double-fire.
         */;
        _proto.tryHandleHudPointer = function tryHandleHudPointer(e) {
          var _this$stubOverlay3, _this$cityContextCard7, _this$cityContextCard8;
          var loc = e.getUILocation();
          var local = this.uiToCanvasLocal(loc.x, loc.y);
          if ((_this$stubOverlay3 = this.stubOverlay) != null && _this$stubOverlay3.root.active) {
            if (pointHitsNested(this.stubOverlay.closeButton, local)) {
              this.hideStubOverlay();
              return true;
            }
            if (pointHitsNested(this.stubOverlay.root, local)) {
              return true; // swallow clicks inside stub
            }
          }

          if (this.mode === 'domestic') {
            if (pointHitsNested(this.domesticCloseButton, local)) {
              this.onBackToMapClicked();
              return true;
            }
            return false;
          }
          if (this.mode !== 'map') {
            return false;
          }
          if (pointHitsNested((_this$cityContextCard7 = (_this$cityContextCard8 = this.cityContextCard) == null ? void 0 : _this$cityContextCard8.closeButton) != null ? _this$cityContextCard7 : null, local)) {
            var _this$session2, _this$exclusiveUi2;
            (_this$session2 = this.session) == null || _this$session2.selectCity(null);
            (_this$exclusiveUi2 = this.exclusiveUi) == null || _this$exclusiveUi2.closeAll();
            refreshCityContextActions(this.cityContextCard, 'none');
            refreshCityContextCard(this.cityContextCard, null);
            this.refreshSelectSummary();
            this.paintSelectionHighlight();
            return true;
          }
          var ctxOwned = this.contextOwnedActionAt(local);
          if (ctxOwned) {
            this.onEnterCityClicked();
            return true;
          }
          var ctxForeign = this.contextForeignActionAt(local);
          if (ctxForeign) {
            this.onForeignCityAction(ctxForeign);
            return true;
          }
          if (pointHitsNested(this.adviceExpandButton, local)) {
            this.openAdviceExpand();
            return true;
          }
          if (this.pointHitsButton(this.enterCityButton, local)) {
            this.onEnterCityClicked();
            return true;
          }
          if (this.pointHitsButton(this.endTurnButton, local)) {
            void this.onEndTurnClicked();
            return true;
          }
          if (this.pointHitsButton(this.saveButton, local)) {
            this.onSaveClicked();
            return true;
          }
          if (this.pointHitsButton(this.newGameButton, local)) {
            this.onNewGameClicked();
            return true;
          }
          if (this.pointHitsButton(this.logRailButton, local)) {
            this.setAdviceLogTab('log');
            return true;
          }
          if (this.tryHandleAdviceTabAt(local)) {
            return true;
          }
          var foreignHit = this.foreignActionAt(local);
          if (foreignHit) {
            this.onForeignCityAction(foreignHit);
            return true;
          }
          return false;
        };
        _proto.pointHitsAdviceTabs = function pointHitsAdviceTabs(local) {
          if (!this.adviceLogTabs) {
            return false;
          }
          return pointHitsNested(this.adviceLogTabs.adviceTab, local) || pointHitsNested(this.adviceLogTabs.logTab, local);
        };
        _proto.tryHandleAdviceTabAt = function tryHandleAdviceTabAt(local) {
          if (!this.adviceLogTabs) {
            return false;
          }
          if (pointHitsNested(this.adviceLogTabs.adviceTab, local)) {
            this.setAdviceLogTab('advice');
            return true;
          }
          if (pointHitsNested(this.adviceLogTabs.logTab, local)) {
            this.setAdviceLogTab('log');
            return true;
          }
          return false;
        };
        _proto.pointHitsForeignAction = function pointHitsForeignAction(local) {
          return this.foreignActionAt(local) !== null;
        };
        _proto.pointHitsContextAction = function pointHitsContextAction(local) {
          return this.contextOwnedActionAt(local) || this.contextForeignActionAt(local) !== null;
        };
        _proto.contextOwnedActionAt = function contextOwnedActionAt(local) {
          var _this$cityContextCard9;
          if (!((_this$cityContextCard9 = this.cityContextCard) != null && _this$cityContextCard9.root.active) || !this.cityContextCard.actionRoot.active) {
            return false;
          }
          for (var _iterator2 = _createForOfIteratorHelperLoose(this.cityContextCard.ownedActionButtons), _step2; !(_step2 = _iterator2()).done;) {
            var btn = _step2.value;
            if (btn.active && this.pointHitsButton(btn, local)) {
              return true;
            }
          }
          return false;
        };
        _proto.contextForeignActionAt = function contextForeignActionAt(local) {
          var _this$cityContextCard10;
          if (!((_this$cityContextCard10 = this.cityContextCard) != null && _this$cityContextCard10.root.active) || !this.cityContextCard.actionRoot.active) {
            return null;
          }
          for (var i = 0; i < this.cityContextCard.foreignActionButtons.length; i += 1) {
            var btn = this.cityContextCard.foreignActionButtons[i];
            if (btn.active && this.pointHitsButton(btn, local)) {
              var _MapScene$FOREIGN_ACT;
              return (_MapScene$FOREIGN_ACT = MapScene.FOREIGN_ACTIONS[i]) != null ? _MapScene$FOREIGN_ACT : null;
            }
          }
          return null;
        };
        _proto.foreignActionAt = function foreignActionAt(local) {
          var _this$foreignActionRo;
          if (!((_this$foreignActionRo = this.foreignActionRoot) != null && _this$foreignActionRo.active)) {
            return null;
          }
          for (var i = 0; i < this.foreignActionButtons.length; i += 1) {
            var btn = this.foreignActionButtons[i];
            if (this.pointHitsButton(btn, local)) {
              var _MapScene$FOREIGN_ACT2;
              return (_MapScene$FOREIGN_ACT2 = MapScene.FOREIGN_ACTIONS[i]) != null ? _MapScene$FOREIGN_ACT2 : null;
            }
          }
          return null;
        }

        /** Sync CityContextCard in-panel action row with selection ownership. */;
        _proto.refreshContextActionRow = function refreshContextActionRow(owned) {
          var _this$exclusiveUi3, _this$strings3, _ctx$enter, _ctx$march, _ctx$diplomacy, _ctx$recruit, _ctx$info;
          if (!this.cityContextCard || !this.session) {
            refreshCityContextActions(this.cityContextCard, 'none');
            return;
          }
          var code = this.session.getSelectedCity();
          if (!code || this.mode !== 'map') {
            refreshCityContextActions(this.cityContextCard, 'none');
            return;
          }
          // Only show when context panel is the active exclusive detail.
          if (((_this$exclusiveUi3 = this.exclusiveUi) == null ? void 0 : _this$exclusiveUi3.getKind()) !== 'context') {
            refreshCityContextActions(this.cityContextCard, 'none');
            return;
          }
          var ctx = (_this$strings3 = this.strings) == null ? void 0 : _this$strings3.map.contextActions;
          refreshCityContextActions(this.cityContextCard, owned ? 'owned' : 'foreign', {
            enter: (_ctx$enter = ctx == null ? void 0 : ctx.enter) != null ? _ctx$enter : '도시 진입(내정)',
            march: (_ctx$march = ctx == null ? void 0 : ctx.march) != null ? _ctx$march : '전행',
            diplomacy: (_ctx$diplomacy = ctx == null ? void 0 : ctx.diplomacy) != null ? _ctx$diplomacy : '외교',
            recruit: (_ctx$recruit = ctx == null ? void 0 : ctx.recruit) != null ? _ctx$recruit : '인재영입',
            info: (_ctx$info = ctx == null ? void 0 : ctx.info) != null ? _ctx$info : '정보'
          });
        };
        _proto.layoutLeftControlStack = function layoutLeftControlStack() {
          var _this$session3,
            _this$adviceLogTabs,
            _this8 = this,
            _this$strings6;
          // Circular proceed stays under the portrait — not in the vertical command rail.
          if (this.endTurnButton) {
            this.endTurnButton.setPosition(RTK_HUD.proceedX, RTK_HUD.proceedY, 0);
            styleCircularProceedButton(this.endTurnButton, this.endTurnLabel);
            var eut = this.endTurnButton.getComponent(UITransform);
            if (eut) {
              eut.setAnchorPoint(0.5, 0.5);
            }
          }
          var owned = this.canEnterSelectedCity();
          var hasSelection = !!((_this$session3 = this.session) != null && _this$session3.getSelectedCity());
          var foreignActive = hasSelection && !owned;
          var selectedId = owned ? 'appoint' : foreignActive ? 'march' : ((_this$adviceLogTabs = this.adviceLogTabs) == null ? void 0 : _this$adviceLogTabs.getTab()) === 'log' ? 'log' : null;
          var place = function place(btn, index) {
            // Identical X for every slot — selected highlight must not shift X.
            var y = LEFT_STACK_TOP_Y - index * LEFT_STACK_GAP;
            btn.setPosition(LEFT_STACK_X, y, 0);
            var ut = btn.getComponent(UITransform);
            if (ut) {
              ut.setContentSize(LEFT_BTN_W, LEFT_BTN_H);
              ut.setAnchorPoint(0.5, 0.5);
            }
            btn.active = _this8.mode === 'map';
          };
          if (this.foreignActionRoot) {
            this.foreignActionRoot.setPosition(0, 0, 0);
            this.foreignActionRoot.active = this.mode === 'map';
          }

          // Slot 0 — 임면
          if (this.enterCityButton) {
            var _ref, _this$strings$map$ent, _this$strings4, _this$strings5;
            place(this.enterCityButton, 0);
            var slot = COMMAND_RAIL_SLOTS[0];
            var enterText = (_ref = (_this$strings$map$ent = (_this$strings4 = this.strings) == null ? void 0 : _this$strings4.map.enterCity) != null ? _this$strings$map$ent : (_this$strings5 = this.strings) == null || (_this$strings5 = _this$strings5.map.hudMenu) == null ? void 0 : _this$strings5.appoint) != null ? _ref : slot.label;
            styleCommandRailSlot(this.enterCityButton, enterText, slot.icon, selectedId === 'appoint', owned);
          }

          // Slots 1..4 — foreign actions (always shown; dim when not applicable)
          var fa = (_this$strings6 = this.strings) == null ? void 0 : _this$strings6.map.foreignActions;
          var foreignLabels = fa ? [fa.march, fa.diplomacy, fa.recruit, fa.info] : null;
          this.foreignActionButtons.forEach(function (btn, i) {
            var _foreignLabels$i;
            place(btn, i + 1);
            var slot = COMMAND_RAIL_SLOTS[i + 1];
            var text = (_foreignLabels$i = foreignLabels == null ? void 0 : foreignLabels[i]) != null ? _foreignLabels$i : slot.label;
            var id = slot.id;
            styleCommandRailSlot(btn, text, slot.icon, selectedId === id, foreignActive);
          });

          // Slot 5 — 로그
          if (this.logRailButton) {
            place(this.logRailButton, 5);
            var _slot = COMMAND_RAIL_SLOTS[5];
            styleCommandRailSlot(this.logRailButton, _slot.label, _slot.icon, selectedId === 'log', true);
          }
          this.layoutSessionActionButtons();
        }

        /** Keep HUD / labels / domestic above MapRoot so map pan never blocks buttons. */;
        _proto.raiseOverlayNodes = function raiseOverlayNodes() {
          var _this$turnLabel, _this$selectSummaryLa, _this$minimapHud, _this$cityContextCard11, _this$stubOverlay4, _this$domesticConfirm, _this$startSetupOverl3;
          var order = [this.menuSpine, this.playerCardRoot, (_this$turnLabel = this.turnLabel) == null ? void 0 : _this$turnLabel.node, (_this$selectSummaryLa = this.selectSummaryLabel) == null ? void 0 : _this$selectSummaryLa.node, (_this$minimapHud = this.minimapHud) == null ? void 0 : _this$minimapHud.root, this.adviceBarRoot, this.mapHud, this.endTurnButton, this.enterCityButton, this.foreignActionRoot, this.logRailButton, this.saveButton, this.newGameButton, (_this$cityContextCard11 = this.cityContextCard) == null ? void 0 : _this$cityContextCard11.root, this.domesticRoot, (_this$stubOverlay4 = this.stubOverlay) == null ? void 0 : _this$stubOverlay4.root, (_this$domesticConfirm = this.domesticConfirm) == null ? void 0 : _this$domesticConfirm.root, (_this$startSetupOverl3 = this.startSetupOverlay) == null ? void 0 : _this$startSetupOverl3.root];
          for (var _i = 0, _order = order; _i < _order.length; _i++) {
            var n = _order[_i];
            if (n && n.parent === this.node) {
              n.setSiblingIndex(this.node.children.length - 1);
            }
          }
          this.layoutSessionActionButtons();
        };
        _proto.buildDomesticPanel = function buildDomesticPanel() {
          var _this9 = this;
          this.domesticRoot = this.ensureChild('DomesticRoot');
          this.domesticRoot.layer = Layers.Enum.UI_2D;
          this.domesticRoot.active = false;
          paintDomesticChrome(this.domesticRoot, DOM_PANEL_W, DOM_PANEL_H);
          ensureWatermarkTitle(this.domesticRoot, 'DomesticWatermark', '내정', 90);
          this.domesticCloseButton = ensurePanelCloseButton(this.domesticRoot, DOM_PANEL_W, DOM_PANEL_H);
          this.bindControlButton(this.domesticCloseButton, function () {
            return _this9.onBackToMapClicked();
          });

          // Zones: frame (inset) | leftRail (buttons) | bodyText (labels only). Never overlap.
          var domW = DOM_PANEL_W;
          var domH = DOM_PANEL_H;
          var domPad = Math.max(DOM_BORDER_INSET, resolveUiTextInset(domW, domH, UI_TEXT_INSET));
          var textLeft = DOM_BODY_LEFT;
          var textW = Math.max(1, domW / 2 - domPad - textLeft);
          this.domesticTitle = ensureLabel(this.domesticRoot, 'DomesticTitle', '내정', 230, 22);
          this.domesticTitle.node.setPosition(textLeft, domH / 2 - domPad - 14, 0);
          this.domesticTitle.horizontalAlign = Label.HorizontalAlign.LEFT;
          this.domesticTitle.verticalAlign = Label.VerticalAlign.CENTER;
          this.domesticTitle.overflow = Label.Overflow.CLAMP;
          this.domesticTitle.color = rtkColor(RTK14.goldLight, 255);
          var titleUt = this.domesticTitle.node.getComponent(UITransform);
          if (titleUt) {
            titleUt.setContentSize(textW, 28);
            titleUt.setAnchorPoint(0, 0.5);
          }
          this.domesticBody = ensureLabel(this.domesticRoot, 'DomesticBody', '', 40, 14);
          this.domesticBody.node.setPosition(textLeft, 20, 0);
          var bodyUt = this.domesticBody.node.getComponent(UITransform);
          if (bodyUt) {
            bodyUt.setContentSize(textW, 280);
            bodyUt.setAnchorPoint(0, 0.5);
          }
          this.domesticBody.horizontalAlign = Label.HorizontalAlign.LEFT;
          this.domesticBody.verticalAlign = Label.VerticalAlign.CENTER;
          this.domesticBody.overflow = Label.Overflow.CLAMP;
          this.domesticBody.color = rtkColor(RTK14.ink, 255);
          this.domesticHintLabel = ensureLabel(this.domesticRoot, 'DomesticHint', '', -200, 12);
          this.domesticHintLabel.node.setPosition(textLeft, -domH / 2 + domPad + 24, 0);
          this.domesticHintLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
          this.domesticHintLabel.verticalAlign = Label.VerticalAlign.CENTER;
          this.domesticHintLabel.overflow = Label.Overflow.CLAMP;
          this.domesticHintLabel.color = rtkColor(RTK14.goldLight, 255);
          var hintUt = this.domesticHintLabel.node.getComponent(UITransform);
          if (hintUt) {
            hintUt.setContentSize(textW, 40);
            hintUt.setAnchorPoint(0, 0.5);
          }
          this.domesticQueueLabel = ensureLabel(this.domesticRoot, 'DomesticQueue', '', -40, 12);
          this.domesticQueueLabel.node.setPosition(textLeft, -domH / 2 + domPad + 90, 0);
          this.domesticQueueLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
          this.domesticQueueLabel.verticalAlign = Label.VerticalAlign.CENTER;
          this.domesticQueueLabel.overflow = Label.Overflow.CLAMP;
          var qUt = this.domesticQueueLabel.node.getComponent(UITransform);
          if (qUt) {
            qUt.setContentSize(textW, 80);
            qUt.setAnchorPoint(0, 0.5);
          }
          this.ensureDomesticChild('CommandButtons');
          this.ensureDomesticChild('OfficerButtons');
        };
        _proto.hideStubOverlay = function hideStubOverlay() {
          var _this$exclusiveUi5;
          if (this.endingActive) {
            var _this$exclusiveUi4;
            this.endingActive = false;
            (_this$exclusiveUi4 = this.exclusiveUi) == null || _this$exclusiveUi4.closeAll();
            director.loadScene('WorldSelect');
            return;
          }
          if (((_this$exclusiveUi5 = this.exclusiveUi) == null ? void 0 : _this$exclusiveUi5.getKind()) === 'stub') {
            var _this$session4;
            // Return to city context if a city remains selected.
            if (this.mode === 'map' && (_this$session4 = this.session) != null && _this$session4.getSelectedCity()) {
              this.exclusiveUi.showPanel('context');
              this.refreshSelectSummary();
            } else {
              this.exclusiveUi.closeAll();
            }
          } else {
            var _this$stubOverlay5;
            (_this$stubOverlay5 = this.stubOverlay) == null || _this$stubOverlay5.hide();
          }
          this.raiseOverlayNodes();
        };
        _proto.openStubPanel = function openStubPanel(title, body) {
          var _this$exclusiveUi6;
          if (!this.stubOverlay) {
            return;
          }
          this.stubOverlay.setContent(title, body);
          (_this$exclusiveUi6 = this.exclusiveUi) == null || _this$exclusiveUi6.showPanel('stub');
          this.raiseOverlayNodes();
        };
        _proto.openAdviceExpand = function openAdviceExpand() {
          var _this$strings$map$adv, _this$strings7, _this$strings$map$adv2, _this$strings8;
          var title = (_this$strings$map$adv = (_this$strings7 = this.strings) == null ? void 0 : _this$strings7.map.adviceExpandTitle) != null ? _this$strings$map$adv : '조언·상황 보고';
          var body = [(_this$strings$map$adv2 = (_this$strings8 = this.strings) == null ? void 0 : _this$strings8.map.adviceExpandBody) != null ? _this$strings$map$adv2 : '', '', '—— 최근 조언 ——', this.adviceText || '(없음)', '', '—— 최근 로그 ——'].concat(this.logLines.slice(-8).length > 0 ? this.logLines.slice(-8).map(function (l, i) {
            return i + 1 + ". " + l;
          }) : ['(로그 없음)']).join('\n');
          this.openStubPanel(title, body);
        };
        _proto.ensureDomesticChild = function ensureDomesticChild(name) {
          var child = this.domesticRoot.getChildByName(name);
          if (!child) {
            child = new Node(name);
            this.domesticRoot.addChild(child);
          }
          child.layer = Layers.Enum.UI_2D;
          return child;
        };
        _proto.bindMapPan = function bindMapPan() {
          var _this10 = this,
            _MOUSE_DOWN2,
            _MOUSE_MOVE,
            _MOUSE_UP3,
            _MOUSE_WHEEL;
          var root = this.mapRoot;
          root.off(Node.EventType.TOUCH_START);
          root.off(Node.EventType.TOUCH_MOVE);
          root.off(Node.EventType.TOUCH_END);
          root.off(Node.EventType.TOUCH_CANCEL);
          var beginPinch = function beginPinch(a, b) {
            _this10.mapPinching = true;
            _this10.dragMoved = true; // never treat pinch as city tap
            _this10.pinchLastDist = touchDistance(a, b);
            _this10.pinchLastMid = touchMidpoint(a, b);
            _this10.mapPointerDown = true;
          };
          var endPinch = function endPinch(remaining) {
            var wasPinching = _this10.mapPinching;
            _this10.mapPinching = false;
            _this10.pinchLastDist = 0;
            if (wasPinching) {
              _this10.relayoutCityLabelsAfterZoom();
            }
            if (remaining) {
              _this10.lastTouch.set(remaining.x, remaining.y, 0);
              _this10.mapPointerDown = true;
            }
          };
          var onStart = function onStart(e) {
            if (_this10.mode !== 'map') {
              return;
            }
            var pts = _this10.collectTouchPoints(e);
            if (pts.length >= 2) {
              beginPinch(pts[0], pts[1]);
              return;
            }
            _this10.mapPointerDown = true;
            // HUD sits above MapRoot in sibling order, but giant MapRoot UITransform
            // still steals some mouse paths — claim those for buttons on pointer-up.
            if (_this10.isHudControlAt(e)) {
              _this10.dragMoved = true; // suppress tap-select; action runs on end
              var _loc = e.getUILocation();
              _this10.lastTouch.set(_loc.x, _loc.y, 0);
              return;
            }
            _this10.dragMoved = false;
            var loc = e.getUILocation();
            _this10.lastTouch.set(loc.x, loc.y, 0);
          };
          var onMove = function onMove(e) {
            var _pts$;
            if (_this10.mode !== 'map') {
              return;
            }
            var pts = _this10.collectTouchPoints(e);
            // Two-finger pinch zoom — do not pan while pinching.
            if (pts.length >= 2) {
              if (!_this10.mapPinching) {
                beginPinch(pts[0], pts[1]);
              }
              var dist = touchDistance(pts[0], pts[1]);
              var mid = touchMidpoint(pts[0], pts[1]);
              var factor = pinchZoomFactor(_this10.pinchLastDist, dist);
              if (factor !== 1 && _this10.pinchLastDist > 0) {
                _this10.applyMapZoomAt(factor, mid.x, mid.y, false);
              }
              _this10.pinchLastDist = dist;
              _this10.pinchLastMid = mid;
              return;
            }
            if (_this10.mapPinching) {
              // Dropped to one finger mid-gesture: stop zoom, allow pan from here.
              endPinch(pts[0]);
            }
            var loc = (_pts$ = pts[0]) != null ? _pts$ : e.getUILocation();
            // Hover / cursor-only move: update last point, never translate.
            if (!shouldApplyMapPan(_this10.mapPointerDown)) {
              _this10.lastTouch.set(loc.x, loc.y, 0);
              return;
            }
            // Press over left HUD: keep tap suppressed, do not pan under buttons.
            if (_this10.isHudControlAt(e)) {
              _this10.lastTouch.set(loc.x, loc.y, 0);
              return;
            }
            var dx = loc.x - _this10.lastTouch.x;
            var dy = loc.y - _this10.lastTouch.y;
            if (Math.abs(dx) + Math.abs(dy) > 4) {
              _this10.dragMoved = true;
            }
            var pos = root.position;
            root.setPosition(pos.x + dx, pos.y + dy, pos.z);
            _this10.lastTouch.set(loc.x, loc.y, 0);
          };
          var onEnd = function onEnd(e) {
            var pts = _this10.collectTouchPoints(e);
            if (_this10.mapPinching) {
              if (pts.length >= 2) {
                // Still two touches somehow — keep pinching.
                return;
              }
              endPinch(pts[0]);
              if (pts.length >= 1) {
                // One finger remains: wait for its up before treating as tap.
                return;
              }
              _this10.mapPointerDown = false;
              return;
            }
            _this10.mapPointerDown = false;
            if (_this10.mode !== 'map') {
              return;
            }
            // Mouse-up over HUD (press started on map or stolen by MapRoot).
            if (_this10.tryHandleHudPointer(e)) {
              _this10.dragMoved = false;
              return;
            }
            if (_this10.dragMoved) {
              return;
            }
            _this10.onMapTapped(e);
          };
          root.on(Node.EventType.TOUCH_START, onStart, this);
          root.on(Node.EventType.TOUCH_MOVE, onMove, this);
          root.on(Node.EventType.TOUCH_END, onEnd, this);
          root.on(Node.EventType.TOUCH_CANCEL, function () {
            if (_this10.mapPinching) {
              _this10.relayoutCityLabelsAfterZoom();
            }
            _this10.mapPinching = false;
            _this10.pinchLastDist = 0;
            _this10.mapPointerDown = false;
            _this10.dragMoved = false;
          }, this);

          // Desktop mouse (web-desktop may not synthesize touch for every path).
          // MOUSE_MOVE fires on hover — gated by mapPointerDown above.
          var mouseDown = (_MOUSE_DOWN2 = Node.EventType.MOUSE_DOWN) != null ? _MOUSE_DOWN2 : 'mouse-down';
          var mouseMove = (_MOUSE_MOVE = Node.EventType.MOUSE_MOVE) != null ? _MOUSE_MOVE : 'mouse-move';
          var mouseUp = (_MOUSE_UP3 = Node.EventType.MOUSE_UP) != null ? _MOUSE_UP3 : 'mouse-up';
          root.off(mouseDown);
          root.off(mouseMove);
          root.off(mouseUp);
          root.on(mouseDown, onStart, this);
          root.on(mouseMove, onMove, this);
          root.on(mouseUp, onEnd, this);

          // Wheel zoom (Cocos path) — DOM bridge also listens for web-desktop.
          var wheel = (_MOUSE_WHEEL = Node.EventType.MOUSE_WHEEL) != null ? _MOUSE_WHEEL : 'mouse-wheel';
          root.off(wheel);
          root.on(wheel, function (e) {
            var _e$_scrollY, _ref2, _ref3;
            if (_this10.mode !== 'map' || !_this10.mapRoot) {
              return;
            }
            var scroll = typeof e.getScrollY === 'function' ? e.getScrollY() : (_e$_scrollY = e._scrollY) != null ? _e$_scrollY : 0;
            var factor = wheelZoomFactorFromScrollY(scroll);
            if (factor === 1) {
              return;
            }
            var loc = (_ref2 = (_ref3 = typeof e.getUILocation === 'function' ? e.getUILocation() : null) != null ? _ref3 : typeof e.getLocation === 'function' ? e.getLocation() : null) != null ? _ref2 : {
              x: _this10.lastTouch.x,
              y: _this10.lastTouch.y
            };
            _this10.applyMapZoomAt(factor, loc.x, loc.y);
          }, this);
        }

        /** Active touch UI locations for pinch (getAllTouches preferred). */;
        _proto.collectTouchPoints = function collectTouchPoints(e) {
          var _ref4;
          var raw = (_ref4 = typeof e.getAllTouches === 'function' ? e.getAllTouches() : null) != null ? _ref4 : typeof e.getTouches === 'function' ? e.getTouches() : null;
          if (raw && raw.length > 0) {
            return raw.map(function (t) {
              var loc = t.getUILocation();
              return {
                x: loc.x,
                y: loc.y
              };
            });
          }
          var loc = e.getUILocation();
          return [{
            x: loc.x,
            y: loc.y
          }];
        }

        /**
         * Scale MapRoot around a canvas-local pivot (cursor / pinch midpoint).
         * @param relayoutLabels when false (pinch move), defer CityLabelLayout to gesture end.
         */;
        _proto.applyMapZoomAt = function applyMapZoomAt(factor, pivotX, pivotY, relayoutLabels) {
          if (relayoutLabels === void 0) {
            relayoutLabels = true;
          }
          if (!this.mapRoot || this.mode !== 'map') {
            return;
          }
          var oldScale = this.mapScale || 1;
          var newScale = applyZoomFactor(oldScale, factor);
          if (Math.abs(newScale - oldScale) < 1e-6) {
            return;
          }
          var pos = this.mapRoot.position;
          var next = zoomRootPosition(pos.x, pos.y, oldScale, newScale, pivotX, pivotY);
          this.mapScale = newScale;
          this.mapRoot.setScale(newScale, newScale, 1);
          this.mapRoot.setPosition(next.x, next.y, pos.z);
          if (relayoutLabels) {
            this.relayoutCityLabelsAfterZoom();
          }
        }

        /** Re-run CityLabelLayout + plates/labels after scale change (overlap avoidance). */;
        _proto.relayoutCityLabelsAfterZoom = function relayoutCityLabelsAfterZoom() {
          var _this$session5, _config$namePlateBg, _this$session$getPlay, _this$session6;
          if (!this.labelLayer || this.cityRenders.length === 0) {
            return;
          }
          var config = (_this$session5 = this.session) == null ? void 0 : _this$session5.getMapUiConfig();
          var plateBg = (_config$namePlateBg = config == null ? void 0 : config.namePlateBg) != null ? _config$namePlateBg : '#ffffff';
          var playerFaction = (_this$session$getPlay = (_this$session6 = this.session) == null ? void 0 : _this$session6.getPlayerFaction()) != null ? _this$session$getPlay : 'f01';
          var fontSize = Math.max(CITY_LABEL_FONT_MIN, Math.round(CITY_LABEL_FONT_BASE / Math.max(this.mapScale, 0.45)));
          applyCityLabelLayout(this.cityRenders, playerFaction, fontSize);
          var plateNode = this.labelLayer.getChildByName('NamePlates');
          if (!plateNode) {
            plateNode = new Node('NamePlates');
            plateNode.layer = Layers.Enum.UI_2D;
            plateNode.addComponent(UITransform).setContentSize(9000, 9000);
            plateNode.addComponent(Graphics);
            this.labelLayer.addChild(plateNode);
            plateNode.setSiblingIndex(0);
          }
          var plateGfx = plateNode.getComponent(Graphics);
          if (plateGfx) {
            paintCityNamePlates(plateGfx, this.cityRenders, plateBg, fontSize);
          }
          for (var _iterator3 = _createForOfIteratorHelperLoose(this.cityRenders), _step3; !(_step3 = _iterator3()).done;) {
            var city = _step3.value;
            ensureCityLabel(this.labelLayer, city, {
              fontSize: fontSize,
              textColor: city.borderColor
            });
          }
        };
        _proto.bindSession = /*#__PURE__*/function () {
          var _bindSession = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee2(session) {
            var _this$cityPanel, _this$generalList, _this$commandPanel, _session$firstOwnedCi;
            var strings, _this$minimapHud$root2, _this$minimapHud$root3, miniTitle, miniHelp, _this$exclusiveUi7, home, _this$exclusiveUi8;
            return _regeneratorRuntime().wrap(function _callee2$(_context2) {
              while (1) switch (_context2.prev = _context2.next) {
                case 0:
                  this.session = session;
                  _context2.next = 3;
                  return loadUiStrings();
                case 3:
                  strings = _context2.sent;
                  this.strings = strings;
                  this.turnPrefix = strings.map.turnPrefix;
                  this.endTurnLabel = strings.map.endTurn;
                  if (this.endTurnButton) {
                    styleCircularProceedButton(this.endTurnButton, this.endTurnLabel);
                  }
                  this.layoutSessionActionButtons();
                  if (strings.map.adviceDefault) {
                    this.pushAdvice(strings.map.adviceDefault);
                  }
                  if (this.minimapHud) {
                    miniTitle = (_this$minimapHud$root2 = this.minimapHud.root.getChildByName('MiniTitle')) == null ? void 0 : _this$minimapHud$root2.getComponent(Label);
                    if (miniTitle && strings.map.minimapTitle) {
                      miniTitle.string = strings.map.minimapTitle;
                    }
                    miniHelp = (_this$minimapHud$root3 = this.minimapHud.root.getChildByName('MiniHelp')) == null ? void 0 : _this$minimapHud$root3.getComponent(Label);
                    if (miniHelp && strings.map.minimapHelp) {
                      miniHelp.string = strings.map.minimapHelp;
                    }
                  }
                  this.layoutLeftControlStack();
                  (_this$cityPanel = this.cityPanel) == null || _this$cityPanel.bindSession(session, strings.cityPanel.empty, {
                    owner: strings.cityPanel.owner,
                    population: strings.cityPanel.population,
                    gold: strings.cityPanel.gold,
                    morale: strings.cityPanel.morale,
                    defense: strings.cityPanel.defense,
                    commerce: strings.cityPanel.commerce,
                    troops: strings.cityPanel.troops,
                    food: strings.cityPanel.food,
                    garrison: strings.cityPanel.garrison,
                    neutralOwner: strings.map.neutralOwner
                  });
                  (_this$generalList = this.generalList) == null || _this$generalList.bindSession(session);
                  (_this$commandPanel = this.commandPanel) == null || _this$commandPanel.bindSession(session);
                  this.buildWorldMap();
                  this.renderWorldHexes();
                  this.applyInitialScale();
                  this.raiseOverlayNodes();
                  this.setMode('map');
                  this.refreshHud();
                  this.layoutSessionActionButtons();

                  // New campaign: force city→officer setup before map play (do not auto-skip).
                  if (!session.isStartSetupPending()) {
                    _context2.next = 29;
                    break;
                  }
                  (_this$exclusiveUi7 = this.exclusiveUi) == null || _this$exclusiveUi7.closeAll();
                  if (!this.startSetupOverlay) {
                    this.startSetupOverlay = buildStartSetupOverlay(this.node, 'StartSetupOverlay');
                    this.bindStartSetupChrome();
                  }
                  this.showStartSetupOverlay();
                  this.raiseOverlayNodes();
                  if (this.statusLabel) {
                    this.statusLabel.string = '본거지 도시와 초기 인재를 선택한 뒤 확정하십시오.';
                  }
                  return _context2.abrupt("return");
                case 29:
                  // Continue / after setup: select home city + show CityContext.
                  home = (_session$firstOwnedCi = session.firstOwnedCityCode()) != null ? _session$firstOwnedCi : session.getSelectedCity();
                  if (home) {
                    this.onCityClicked(home);
                    if (this.mode === 'map' && this.session.getSelectedCity()) {
                      (_this$exclusiveUi8 = this.exclusiveUi) == null || _this$exclusiveUi8.showPanel('context');
                      this.refreshSelectSummary();
                      this.raiseOverlayNodes();
                    }
                  } else {
                    this.updateEnterCityButtonState();
                    if (this.statusLabel) {
                      this.statusLabel.string = strings.map.selectHint;
                    }
                  }
                case 31:
                case "end":
                  return _context2.stop();
              }
            }, _callee2, this);
          }));
          function bindSession(_x) {
            return _bindSession.apply(this, arguments);
          }
          return bindSession;
        }();
        _proto.buildWorldMap = function buildWorldMap() {
          if (!this.session) {
            return;
          }
          var markers = this.session.cityMarkers();
          var seed = this.session.getState().rngSeed || 1;
          var config = this.session.getMapUiConfig();
          if (!config) {
            this.worldMap = null;
            this.cityRenders = [];
            if (this.statusLabel) {
              this.statusLabel.string = '맵 UI 설정 없음';
            }
            return;
          }
          try {
            // World1(역사): full-world silhouette + unowned gray. Myth/fantasy: East Asia.
            var world = this.session.getState().world;
            var scope = world === WorldId.History ? 'world' : 'eastAsia';
            var homeCityCode = this.session.firstOwnedCityCode();
            this.worldMap = generateWorldHexMap(markers.map(function (m) {
              return {
                code: m.code,
                country: m.country,
                region: m.region,
                population: m.population
              };
            }), {
              seed: seed,
              minHexes: 3,
              maxHexes: 10,
              scope: scope,
              unownedFraction: scope === 'world' ? 0.38 : 0.25,
              homeCityCode: homeCityCode,
              homeMinHexes: HOME_MIN_HEXES
            });
            this.cityRenders = buildCityRenderList(this.worldMap, markers, config, this.session.getPlayerFaction(), WORLD_HEX_SIZE);
          } catch (err) {
            console.error('[MapScene] generateWorldHexMap failed', err);
            this.worldMap = null;
            this.cityRenders = [];
            if (this.statusLabel) {
              this.statusLabel.string = '맵 생성 실패 — 콘솔 로그 확인';
            }
          }
        };
        _proto.applyInitialScale = function applyInitialScale() {
          var _ref5, _this$session$firstOw, _this$session7, _this$session8;
          if (!this.mapRoot || !this.worldMap || this.cityRenders.length === 0) {
            return;
          }
          // WORLD_HEX_SIZE×2: keep ~same mapScale so on-screen hex ≈ 2× prior 100% view.
          var spacingPx = Math.max(40, this.worldMap.seedSpacing * Math.sqrt(3) * WORLD_HEX_SIZE);
          // Was 3.5 at hex=36; half cities-across keeps visual zoom with hex=72.
          var citiesAcross = 1.75;
          var viewWidth = 900;
          this.mapScale = Math.min(1.15, Math.max(0.22, viewWidth / (spacingPx * citiesAcross)));
          this.mapRoot.setScale(this.mapScale, this.mapScale, 1);

          // Prefer the player's home city so Enter is usable without hunting the world map.
          // World1 global silhouette otherwise parks the camera on the land centroid while
          // the single home city (and its green own-ring) sits off-screen.
          var homeCode = (_ref5 = (_this$session$firstOw = (_this$session7 = this.session) == null ? void 0 : _this$session7.firstOwnedCityCode()) != null ? _this$session$firstOw : (_this$session8 = this.session) == null ? void 0 : _this$session8.getSelectedCity()) != null ? _ref5 : null;
          var home = homeCode ? this.cityRenders.find(function (c) {
            return c.code === homeCode;
          }) : null;
          if (home) {
            // Left HUD eats ~220px; bias home slightly right of center.
            this.mapRoot.setPosition(-home.center.x * this.mapScale + 80, -home.center.y * this.mapScale, 0);
            return;
          }

          // Fallback: land centroid (no home yet / load edge cases).
          var sx = 0;
          var sy = 0;
          var n = 0;
          var maxX = Number.NEGATIVE_INFINITY;
          for (var _iterator4 = _createForOfIteratorHelperLoose(this.cityRenders), _step4; !(_step4 = _iterator4()).done;) {
            var city = _step4.value;
            sx += city.center.x;
            sy += city.center.y;
            maxX = Math.max(maxX, city.center.x);
            n += 1;
          }
          var cx = n > 0 ? sx / n : this.cityRenders[0].center.x;
          var cy = n > 0 ? sy / n : this.cityRenders[0].center.y;
          // Bias focus slightly east so right-edge plates are not clipped by the viewport.
          var focusX = cx + (maxX - cx) * 0.1;
          this.mapRoot.setPosition(-focusX * this.mapScale + 60, -cy * this.mapScale, 0);
        };
        _proto.renderWorldHexes = function renderWorldHexes() {
          var _this11 = this,
            _this$session9,
            _config$namePlateBg2,
            _this$session$getPlay2,
            _this$session10;
          if (!this.hexLayer || !this.labelLayer || !this.highlightLayer || !this.worldMap) {
            return;
          }
          this.hexLayer.removeAllChildren();
          this.labelLayer.removeAllChildren();
          this.highlightLayer.removeAllChildren();
          var gNode = new Node('Territories');
          gNode.layer = Layers.Enum.UI_2D;
          gNode.addComponent(UITransform).setContentSize(9000, 9000);
          var g = gNode.addComponent(Graphics);
          this.hexLayer.addChild(gNode);

          // Sea: backdrop + coastal hex ring (distinct teal vs land faction colors).
          paintSeaBackdrop(g, this.worldMap.landHexes.concat(this.worldMap.seaHexes), SEA_FILL);
          // Coastal sea: fill only (no per-hex stroke — stroke looked like a grid ring).
          paintSeaHexes(g, coastalSeaHexes(this.worldMap.seaHexes, this.worldMap.landHexes), new Color(14, 58, 74, 240), null);

          // Terrain under cities: unowned gray, desert sand, mountain peaks.
          var ownedKeys = new Set(this.worldMap.hexToCity.keys());
          var unownedPlainOrWild = this.worldMap.unownedLandHexes.filter(function (h) {
            var k = hexKey(h);
            var t = _this11.worldMap.terrain.get(k);
            return t !== 'desert' && t !== 'mountain';
          });
          var unownedDesert = this.worldMap.desertHexes.filter(function (h) {
            return !ownedKeys.has(hexKey(h));
          });
          // Owned deserts still show sand tint under city fill? City fill covers — skip owned.
          paintUnownedLand(g, unownedPlainOrWild, WORLD_HEX_SIZE);
          paintDesertLand(g, unownedDesert, WORLD_HEX_SIZE);
          paintMountainLand(g, this.worldMap.mountainHexes, WORLD_HEX_SIZE, this.worldMap.mountainRidges);

          // Dirt roads through valleys (textured path + center guide; never through mountains).
          var safeRoads = this.worldMap.roads.map(function (r) {
            return {
              hexes: r.hexes.filter(function (h) {
                return _this11.worldMap.terrain.get(hexKey(h)) !== 'mountain';
              })
            };
          }).filter(function (r) {
            return r.hexes.length >= 2;
          });
          paintRoadTiles(g, this.worldMap.roadHexes, WORLD_HEX_SIZE, safeRoads);
          var config = (_this$session9 = this.session) == null ? void 0 : _this$session9.getMapUiConfig();
          var plateBg = (_config$namePlateBg2 = config == null ? void 0 : config.namePlateBg) != null ? _config$namePlateBg2 : '#ffffff';
          var playerFaction = (_this$session$getPlay2 = (_this$session10 = this.session) == null ? void 0 : _this$session10.getPlayerFaction()) != null ? _this$session$getPlay2 : 'f01';
          // ×1.5 vs prior base 10 / min 8.
          var fontSize = Math.max(CITY_LABEL_FONT_MIN, Math.round(CITY_LABEL_FONT_BASE / Math.max(this.mapScale, 0.45)));
          applyCityLabelLayout(this.cityRenders, playerFaction, fontSize);
          for (var _iterator5 = _createForOfIteratorHelperLoose(this.cityRenders), _step5; !(_step5 = _iterator5()).done;) {
            var city = _step5.value;
            paintCityTerritory(g, city, undefined, WORLD_HEX_SIZE);
          }
          // B3 silver corner ornaments on external vertices only (shared corners deconflicted).
          paintCityCornerOrnaments(g, this.cityRenders, WORLD_HEX_SIZE);

          // Name plates: shared Graphics on LabelLayer (under text labels).
          var plateNode = new Node('NamePlates');
          plateNode.layer = Layers.Enum.UI_2D;
          plateNode.addComponent(UITransform).setContentSize(9000, 9000);
          var plateGfx = plateNode.addComponent(Graphics);
          this.labelLayer.addChild(plateNode);
          paintCityNamePlates(plateGfx, this.cityRenders, plateBg, fontSize);
          for (var _iterator6 = _createForOfIteratorHelperLoose(this.cityRenders), _step6; !(_step6 = _iterator6()).done;) {
            var _city = _step6.value;
            ensureCityLabel(this.labelLayer, _city, {
              fontSize: fontSize,
              textColor: _city.borderColor
            });
          }
          // Plates under labels; LabelLayer above hex Graphics, below selection.
          plateNode.setSiblingIndex(0);
          this.hexLayer.setSiblingIndex(0);
          this.labelLayer.setSiblingIndex(1);
          this.highlightLayer.setSiblingIndex(2);
          this.paintSelectionHighlight();
          this.refreshMinimap();
        };
        _proto.paintSelectionHighlight = function paintSelectionHighlight() {
          var _this$session$getMapU;
          if (!this.highlightLayer || !this.session) {
            return;
          }
          this.highlightLayer.removeAllChildren();
          var code = this.session.getSelectedCity();
          if (!code) {
            return;
          }
          var city = this.cityRenders.find(function (c) {
            return c.code === code;
          });
          if (!city) {
            return;
          }
          var node = new Node('Selection');
          node.layer = Layers.Enum.UI_2D;
          node.addComponent(UITransform).setContentSize(9000, 9000);
          var g = node.addComponent(Graphics);
          // Selection: brighter silver filigree only (no fill — avoids internal lattice).
          var tokens = (_this$session$getMapU = this.session.getMapUiConfig()) == null ? void 0 : _this$session$getMapU.fantasyBox;
          var selectedLayers = tokens ? clusterOutlineFromTokens(tokens, true) : CLUSTER_OUTLINE_SELECTED;
          paintClusterOutlineTriple(g, city.hexes, WORLD_HEX_SIZE, selectedLayers);
          this.highlightLayer.addChild(node);
        };
        _proto.onMapTapped = function onMapTapped(e) {
          var ui = e.getUILocation();
          var localOnCanvas = this.uiToCanvasLocal(ui.x, ui.y);
          this.selectCityAtCanvasLocal(localOnCanvas.x, localOnCanvas.y);
        };
        _proto.onCityClicked = function onCityClicked(cityCode) {
          var _this$session11, _this$session12, _this$exclusiveUi9, _this$cityPanel2;
          // Block map city focus while city/officer setup overlay is open.
          if ((_this$session11 = this.session) != null && _this$session11.isStartSetupPending()) {
            this.showStartSetupOverlay();
            return;
          }
          (_this$session12 = this.session) == null || _this$session12.selectCity(cityCode);
          // New selection replaces stub — one detail panel only.
          if (((_this$exclusiveUi9 = this.exclusiveUi) == null ? void 0 : _this$exclusiveUi9.getKind()) === 'stub') {
            this.exclusiveUi.closeAll();
          }
          (_this$cityPanel2 = this.cityPanel) == null || _this$cityPanel2.refresh();
          this.paintSelectionHighlight();
          this.refreshSelectSummary();
          this.updateEnterCityButtonState();
          this.updateForeignCityMenu();
          if (this.strings) {
            this.pushAdvice("" + this.strings.map.selectedPrefix + this.ownerLine(cityCode));
          }
        }

        /**
         * Enter gate: trust session ownership (single source of truth).
         * Render faction is visual-only — a stale marker must not block 임면.
         */;
        _proto.canEnterSelectedCity = function canEnterSelectedCity() {
          if (!this.session) {
            return false;
          }
          var code = this.session.getSelectedCity();
          return !!code && this.session.isCityOwnedByPlayer(code);
        };
        _proto.ownerLine = function ownerLine(cityCode) {
          var _panel$ownerName;
          if (!this.session || !this.strings) {
            return cityCode;
          }
          var view = this.session.cityPanelView();
          if (view.code !== cityCode) {
            this.session.selectCity(cityCode);
          }
          var panel = this.session.cityPanelView();
          var owner = (_panel$ownerName = panel.ownerName) != null ? _panel$ownerName : this.strings.map.neutralOwner;
          return panel.name + " (" + owner + ")";
        };
        _proto.onEnterCityClicked = function onEnterCityClicked() {
          var _this$session13;
          if (!((_this$session13 = this.session) != null && _this$session13.getSelectedCity())) {
            if (this.strings) {
              this.pushAdvice(this.strings.map.selectHint);
            }
            return;
          }
          if (!this.canEnterSelectedCity()) {
            if (this.strings) {
              this.pushAdvice(this.strings.map.enterDeniedHint);
            }
            return;
          }
          this.pendingDomestic = [];
          this.selectedOfficerCode = null;
          this.setMode('domestic');
        };
        _proto.onBackToMapClicked = function onBackToMapClicked() {
          this.pendingDomestic = [];
          this.setMode('map');
        };
        _proto.setMode = function setMode(mode) {
          this.mode = mode;
          if (this.mapRoot) {
            this.mapRoot.active = mode === 'map';
          }
          if (this.mapHud) {
            this.mapHud.active = mode === 'map';
          }
          if (this.endTurnButton) {
            this.endTurnButton.active = mode === 'map';
          }
          if (this.enterCityButton) {
            this.enterCityButton.active = mode === 'map';
          }
          if (this.foreignActionRoot && mode !== 'map') {
            this.foreignActionRoot.active = false;
          }
          if (this.playerCardRoot) {
            this.playerCardRoot.active = mode === 'map';
          }
          if (this.adviceBarRoot) {
            this.adviceBarRoot.active = mode === 'map';
          }
          if (this.menuSpine) {
            this.menuSpine.active = mode === 'map';
          }
          if (this.minimapHud) {
            this.minimapHud.root.active = mode === 'map';
          }
          if (this.logRailButton) {
            this.logRailButton.active = mode === 'map';
          }
          if (this.turnLabel) {
            // Hidden mirror label for probes; date lives on player card.
            this.turnLabel.node.active = false;
          }
          if (this.statusLabel) {
            this.statusLabel.node.active = mode === 'map';
          }
          if (this.selectSummaryLabel) {
            this.selectSummaryLabel.node.active = false;
          }
          if (mode === 'domestic') {
            var _this$exclusiveUi10;
            (_this$exclusiveUi10 = this.exclusiveUi) == null || _this$exclusiveUi10.showPanel('domestic');
            this.refreshDomesticPanel();
            this.raiseOverlayNodes();
          } else {
            var _this$exclusiveUi11;
            // Map mode: exclusive panel decided by selection / stub.
            if (((_this$exclusiveUi11 = this.exclusiveUi) == null ? void 0 : _this$exclusiveUi11.getKind()) === 'domestic') {
              this.exclusiveUi.closeAll();
            }
            this.refreshSelectSummary();
            this.updateEnterCityButtonState();
            this.updateForeignCityMenu();
            this.layoutLeftControlStack();
            this.raiseOverlayNodes();
          }
        };
        _proto.refreshDomesticPanel = function refreshDomesticPanel() {
          var _this$cityPanel3;
          if (!this.session || !this.strings) {
            return;
          }
          var view = this.session.cityPanelView();
          var s = this.strings;
          var owned = this.session.isSelectedCityOwnedByPlayer();
          if (this.domesticTitle) {
            this.domesticTitle.string = view.empty ? s.cityPanel.empty : s.domestic.title + ": " + view.name;
          }
          if (this.domesticBody) {
            if (view.empty) {
              this.domesticBody.string = s.cityPanel.empty;
            } else {
              var _view$ownerName, _s$domestic$subtitle, _s$domestic$statsIntr, _s$domestic$generalsI, _s$domestic$closeHint;
              var owner = (_view$ownerName = view.ownerName) != null ? _view$ownerName : s.map.neutralOwner;
              var garrisonLines = view.garrison.length > 0 ? view.garrison.map(function (g, i) {
                return "  " + (i + 1) + ". " + g.name + " (#" + g.code + ")";
              }).join('\n') : '  (주둔 무장 없음)';
              this.domesticBody.string = [(_s$domestic$subtitle = s.domestic.subtitle) != null ? _s$domestic$subtitle : '', '', "\u3010" + ((_s$domestic$statsIntr = s.domestic.statsIntro) != null ? _s$domestic$statsIntr : '도시 현황') + "\u3011", this.session.governorLabel(view.code), this.session.advisorLabel(), s.cityPanel.owner + ": " + owner, s.cityPanel.population + ": " + view.population.toLocaleString('ko-KR'), s.cityPanel.gold + ": " + view.gold.toLocaleString('ko-KR'), s.cityPanel.troops + ": " + view.troops.toLocaleString('ko-KR'), s.cityPanel.morale + ": " + view.morale, s.cityPanel.defense + ": " + view.defense, s.cityPanel.commerce + ": " + view.commerce, s.cityPanel.food + ": " + view.food.toLocaleString('ko-KR'), '', "\u3010" + ((_s$domestic$generalsI = s.domestic.generalsIntro) != null ? _s$domestic$generalsI : '주둔 장수') + "\u3011", garrisonLines, '', (_s$domestic$closeHint = s.domestic.closeHint) != null ? _s$domestic$closeHint : ''].filter(function (line) {
                return line !== undefined;
              }).join('\n');
            }
          }
          if (this.domesticHintLabel) {
            this.domesticHintLabel.string = owned ? s.domestic.needOfficer : s.domestic.notOwned;
          }
          if (!this.selectedOfficerCode && view.garrison.length > 0) {
            this.selectedOfficerCode = view.garrison[0].code;
          }
          this.buildDomesticLeftStack(owned);
          this.refreshDomesticQueueLabel();
          (_this$cityPanel3 = this.cityPanel) == null || _this$cityPanel3.refresh();
        }

        /**
         * Left rail: ScrollView commands + officer scroll + fixed N/max + 맵으로.
         */;
        _proto.buildDomesticLeftStack = function buildDomesticLeftStack(owned) {
          var _this12 = this;
          if (!this.domesticRoot || !this.session || !this.strings) {
            return;
          }
          var cmdRoot = this.ensureDomesticChild('CommandButtons');
          var offRoot = this.ensureDomesticChild('OfficerButtons');
          cmdRoot.removeAllChildren();
          offRoot.removeAllChildren();
          var railBtnW = Math.min(LEFT_BTN_W, DOM_RAIL_W - 4);
          var budget = this.session.cityActionBudget(this.session.getSelectedCity());
          var canAct = owned && budget.left > 0;
          var types = this.session.domesticCommandTypes();
          var cmdScroll = createDomesticScroll(cmdRoot, 'CmdScroll', railBtnW + 8, 260);
          cmdScroll.root.setPosition(DOM_LEFT_X, 70, 0);
          clearScrollContent(cmdScroll.content);
          var _loop2 = function _loop2() {
            var type = _step7.value;
            var btn = ensurePanelButton(cmdScroll.content, "Cmd_" + type, type, 0, railBtnW, DOM_BTN_H, rtkColor(RTK14.boxFillDark, canAct ? 235 : 110));
            styleMenuSlatButton(btn, type, railBtnW, DOM_BTN_H, false);
            _this12.bindControlButton(btn, function () {
              return _this12.onDomesticTypeClicked(type);
            });
          };
          for (var _iterator7 = _createForOfIteratorHelperLoose(types), _step7; !(_step7 = _iterator7()).done;) {
            _loop2();
          }
          layoutScrollColumn(cmdScroll.content, cmdScroll.viewWidth, 4);
          var officers = this.session.cityOfficers(this.session.getSelectedCity());
          var offScroll = createDomesticScroll(offRoot, 'OffScroll', railBtnW + 8, 140);
          offScroll.root.setPosition(DOM_LEFT_X, -120, 0);
          clearScrollContent(offScroll.content);
          var pickTitle = ensureLabel(offScroll.content, 'OfficerPickTitle', this.strings.domestic.officerPick, 0, 12);
          var pickUt = pickTitle.node.getComponent(UITransform);
          if (pickUt) {
            pickUt.setContentSize(railBtnW, 22);
          }
          pickTitle.horizontalAlign = Label.HorizontalAlign.CENTER;
          if (officers.length === 0) {
            var empty = ensureLabel(offScroll.content, 'OfficerEmpty', this.strings.domestic.officerEmpty, 0, 11);
            var emptyUt = empty.node.getComponent(UITransform);
            if (emptyUt) {
              emptyUt.setContentSize(railBtnW, 36);
            }
            empty.overflow = Label.Overflow.CLAMP;
          } else {
            var _loop = function _loop() {
              var officer = _step8.value;
              var selected = _this12.selectedOfficerCode === officer.code;
              var btn = ensurePanelButton(offScroll.content, "Officer_" + officer.code, officer.name, 0, railBtnW, 24, rtkColor(RTK14.boxFillDark, 230));
              styleMenuSlatButton(btn, officer.name, railBtnW, 24, selected);
              var code = officer.code;
              _this12.bindControlButton(btn, function () {
                return _this12.onOfficerClicked(code);
              });
            };
            for (var _iterator8 = _createForOfIteratorHelperLoose(officers), _step8; !(_step8 = _iterator8()).done;) {
              _loop();
            }
          }
          layoutScrollColumn(offScroll.content, offScroll.viewWidth, 3);
          var footer = this.ensureDomesticChild('DomesticFooter');
          footer.removeAllChildren();
          var budgetLabel = ensureLabel(footer, 'BudgetLabel', this.strings.domestic.queueTitle + ": " + budget.left + "/" + budget.max, 0, 13);
          budgetLabel.node.setPosition(DOM_LEFT_X, -DOM_PANEL_H / 2 + 70, 0);
          budgetLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
          budgetLabel.color = rtkColor(RTK14.goldLight, 255);
          var bUt = budgetLabel.node.getComponent(UITransform);
          if (bUt) {
            bUt.setContentSize(railBtnW, 22);
          }
          var backBtn = ensurePanelButton(footer, 'BackToMapButton', this.strings.map.backToMap, 0, railBtnW, DOM_BTN_H);
          styleMenuSlatButton(backBtn, this.strings.map.backToMap, railBtnW, DOM_BTN_H, false);
          backBtn.setPosition(DOM_LEFT_X, -DOM_PANEL_H / 2 + 36, 0);
          this.bindControlButton(backBtn, function () {
            return _this12.onBackToMapClicked();
          });
        };
        _proto.onOfficerClicked = function onOfficerClicked(code) {
          var _this$session$isSelec, _this$session14;
          this.selectedOfficerCode = code;
          var owned = (_this$session$isSelec = (_this$session14 = this.session) == null ? void 0 : _this$session14.isSelectedCityOwnedByPlayer()) != null ? _this$session$isSelec : false;
          this.buildDomesticLeftStack(owned);
          this.refreshDomesticQueueLabel();
        };
        _proto.onDomesticTypeClicked = function onDomesticTypeClicked(type) {
          var _this$selectedOfficer;
          if (!this.session || !this.strings) {
            return;
          }
          if (!this.session.isSelectedCityOwnedByPlayer()) {
            if (this.domesticHintLabel) {
              this.domesticHintLabel.string = this.strings.domestic.notOwned;
            }
            return;
          }
          var budget = this.session.cityActionBudget(this.session.getSelectedCity());
          if (budget.left <= 0) {
            if (this.domesticHintLabel) {
              var _this$strings$domesti;
              this.domesticHintLabel.string = (_this$strings$domesti = this.strings.domestic.budgetExhausted) != null ? _this$strings$domesti : '이번 턴 내정 횟수를 모두 썼습니다.';
            }
            return;
          }
          var officers = this.session.cityOfficers(this.session.getSelectedCity());
          var generalCode = (_this$selectedOfficer = this.selectedOfficerCode) != null ? _this$selectedOfficer : undefined;
          if (generalCode === undefined && officers.length > 0) {
            generalCode = officers[0].code;
            this.selectedOfficerCode = generalCode;
          }
          this.pendingConfirmType = type;
          void this.openDomesticConfirm(type, generalCode);
        };
        _proto.openDomesticConfirm = /*#__PURE__*/function () {
          var _openDomesticConfirm = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee3(type, generalCode) {
            var _this$session$getSele, _officers$find$name, _officers$find, _this$strings$domesti2;
            var cityCode, preview, officers, name, rateLine, adviceLine, body;
            return _regeneratorRuntime().wrap(function _callee3$(_context3) {
              while (1) switch (_context3.prev = _context3.next) {
                case 0:
                  if (!(!this.session || !this.strings || !this.domesticConfirm)) {
                    _context3.next = 2;
                    break;
                  }
                  return _context3.abrupt("return");
                case 2:
                  cityCode = (_this$session$getSele = this.session.getSelectedCity()) != null ? _this$session$getSele : undefined;
                  _context3.next = 5;
                  return this.session.previewDomestic({
                    type: type,
                    generalCode: generalCode,
                    cityCode: cityCode
                  });
                case 5:
                  preview = _context3.sent;
                  officers = this.session.cityOfficers(cityCode);
                  name = (_officers$find$name = (_officers$find = officers.find(function (o) {
                    return o.code === generalCode;
                  })) == null ? void 0 : _officers$find.name) != null ? _officers$find$name : this.strings.domestic.officerAuto;
                  rateLine = formatShownRateLine(preview);
                  adviceLine = preview.advice ? ((_this$strings$domesti2 = this.strings.domestic.adviceLine) != null ? _this$strings$domesti2 : '모사 조언') + ": " + preview.advice : '';
                  body = [preview.summary, "\uC218\uD589\uBB34\uC7A5: " + name, rateLine, adviceLine, '', this.session.advisorLabel(), this.session.governorLabel(cityCode)].filter(Boolean).join('\n');
                  this.domesticConfirm.setContent(type + " \uD655\uC778", body);
                  this.domesticConfirm.show();
                  this.raiseOverlayNodes();
                case 14:
                case "end":
                  return _context3.stop();
              }
            }, _callee3, this);
          }));
          function openDomesticConfirm(_x2, _x3) {
            return _openDomesticConfirm.apply(this, arguments);
          }
          return openDomesticConfirm;
        }();
        _proto.onDomesticConfirmProceed = /*#__PURE__*/function () {
          var _onDomesticConfirmProceed = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee4() {
            var _this$domesticConfirm3, _this$selectedOfficer2, _this$session$getSele2, _officers$find$name2, _officers$find2, _this$cityPanel4;
            var _this$domesticConfirm2, type, officers, generalCode, cityCode, name, result, budget;
            return _regeneratorRuntime().wrap(function _callee4$(_context4) {
              while (1) switch (_context4.prev = _context4.next) {
                case 0:
                  if (!(!this.session || !this.strings || !this.pendingConfirmType)) {
                    _context4.next = 3;
                    break;
                  }
                  (_this$domesticConfirm2 = this.domesticConfirm) == null || _this$domesticConfirm2.hide();
                  return _context4.abrupt("return");
                case 3:
                  type = this.pendingConfirmType;
                  this.pendingConfirmType = null;
                  (_this$domesticConfirm3 = this.domesticConfirm) == null || _this$domesticConfirm3.hide();
                  officers = this.session.cityOfficers(this.session.getSelectedCity());
                  generalCode = (_this$selectedOfficer2 = this.selectedOfficerCode) != null ? _this$selectedOfficer2 : undefined;
                  if (generalCode === undefined && officers.length > 0) {
                    generalCode = officers[0].code;
                  }
                  cityCode = (_this$session$getSele2 = this.session.getSelectedCity()) != null ? _this$session$getSele2 : undefined;
                  name = (_officers$find$name2 = (_officers$find2 = officers.find(function (o) {
                    return o.code === generalCode;
                  })) == null ? void 0 : _officers$find2.name) != null ? _officers$find$name2 : this.strings.domestic.officerAuto;
                  _context4.next = 13;
                  return this.session.applyDomesticNow({
                    type: type,
                    generalCode: generalCode,
                    cityCode: cityCode
                  });
                case 13:
                  result = _context4.sent;
                  (_this$cityPanel4 = this.cityPanel) == null || _this$cityPanel4.refresh();
                  this.refreshDomesticPanel();
                  budget = this.session.cityActionBudget(cityCode);
                  if (this.domesticHintLabel) {
                    this.domesticHintLabel.string = result.message + " (" + budget.left + "/" + budget.max + ")";
                  }
                  this.pushAdvice(type + "(" + name + "): " + (result.ok ? '성공' : '실패'));
                case 19:
                case "end":
                  return _context4.stop();
              }
            }, _callee4, this);
          }));
          function onDomesticConfirmProceed() {
            return _onDomesticConfirmProceed.apply(this, arguments);
          }
          return onDomesticConfirmProceed;
        }();
        _proto.refreshDomesticQueueLabel = function refreshDomesticQueueLabel() {
          var _this$domesticRoot2;
          if (!this.session || !this.strings) {
            return;
          }
          var cityCode = this.session.getSelectedCity();
          var budget = this.session.cityActionBudget(cityCode);
          var s = this.strings.domestic;
          if (this.domesticQueueLabel) {
            this.domesticQueueLabel.string = s.queueTitle + ": " + budget.left + "/" + budget.max;
          }
          var footerBudget = (_this$domesticRoot2 = this.domesticRoot) == null || (_this$domesticRoot2 = _this$domesticRoot2.getChildByName('DomesticFooter')) == null || (_this$domesticRoot2 = _this$domesticRoot2.getChildByName('BudgetLabel')) == null ? void 0 : _this$domesticRoot2.getComponent(Label);
          if (footerBudget) {
            footerBudget.string = s.queueTitle + ": " + budget.left + "/" + budget.max;
          }
        };
        _proto.bindStartSetupChrome = function bindStartSetupChrome() {
          var _this13 = this;
          if (!this.startSetupOverlay) {
            return;
          }
          var root = this.startSetupOverlay.root;
          var _loop3 = function _loop3() {
            var key = _arr[_i2];
            var btn = root.getChildByName("Sort_" + key);
            if (btn) {
              _this13.bindControlButton(btn, function () {
                var _this13$session;
                if (((_this13$session = _this13.session) == null ? void 0 : _this13$session.startSetupPhase()) !== 'officers') {
                  return;
                }
                if (_this13.officerPickSortKey === key) {
                  _this13.officerPickAscending = !_this13.officerPickAscending;
                } else {
                  _this13.officerPickSortKey = key;
                  _this13.officerPickAscending = false;
                }
                _this13.showStartSetupOverlay();
              });
            }
          };
          for (var _i2 = 0, _arr = ['force', 'intel', 'politics', 'charm', 'name']; _i2 < _arr.length; _i2++) {
            _loop3();
          }
          var next = root.getChildByName('SetupNext');
          if (next) {
            this.bindControlButton(next, function () {
              void _this13.onStartSetupNext();
            });
          }
          var skip = root.getChildByName('SetupSkip');
          if (skip) {
            this.bindControlButton(skip, function () {
              void _this13.onStartSetupSkip();
            });
          }
        };
        _proto.showStartSetupOverlay = function showStartSetupOverlay() {
          var _this$exclusiveUi12,
            _this14 = this;
          if (!this.session) {
            return;
          }
          if (!this.startSetupOverlay) {
            this.startSetupOverlay = buildStartSetupOverlay(this.node, 'StartSetupOverlay');
            this.bindStartSetupChrome();
          }
          var phase = this.session.startSetupPhase();
          if (phase === 'done') {
            this.startSetupOverlay.hide();
            return;
          }
          (_this$exclusiveUi12 = this.exclusiveUi) == null || _this$exclusiveUi12.closeAll();
          this.startSetupOverlay.setPhase(phase);
          if (phase === 'city') {
            var _this$setupCityHighli;
            var cities = this.session.setupHomeCandidates();
            if (!this.setupCityHighlight && cities.length > 0) {
              this.setupCityHighlight = cities[0].code;
            }
            var selected = (_this$setupCityHighli = this.setupCityHighlight) != null ? _this$setupCityHighli : this.session.setupSelectedHome();
            this.startSetupOverlay.refreshCities({
              candidates: cities,
              selected: selected
            });
            bindSetupScrollClicks(this.startSetupOverlay, function (node, handler) {
              return _this14.bindControlButton(node, handler);
            }, function (code) {
              _this14.setupCityHighlight = code;
              _this14.showStartSetupOverlay();
            }, function () {
              return undefined;
            });
          } else {
            this.startSetupOverlay.refreshOfficers({
              candidates: this.session.officerPickCandidates(),
              selected: this.session.officerPickSelection(),
              lockedLord: this.session.playerLordCode(),
              maxSelect: 20,
              sortKey: this.officerPickSortKey,
              ascending: this.officerPickAscending
            });
            bindSetupScrollClicks(this.startSetupOverlay, function (node, handler) {
              return _this14.bindControlButton(node, handler);
            }, function () {
              return undefined;
            }, function (code) {
              var _this14$session;
              (_this14$session = _this14.session) == null || _this14$session.toggleOfficerPick(code);
              _this14.showStartSetupOverlay();
            });
          }
          this.startSetupOverlay.root.active = true;
          this.startSetupOverlay.show();
          this.startSetupOverlay.root.setSiblingIndex(this.node.children.length - 1);
          this.raiseOverlayNodes();
        };
        _proto.onStartSetupNext = /*#__PURE__*/function () {
          var _onStartSetupNext = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee5() {
            var _this$startSetupOverl4, _this$cityPanel5;
            var _this$setupCityHighli2, _this$session$setupHo, code, home, _this$exclusiveUi13;
            return _regeneratorRuntime().wrap(function _callee5$(_context5) {
              while (1) switch (_context5.prev = _context5.next) {
                case 0:
                  if (this.session) {
                    _context5.next = 2;
                    break;
                  }
                  return _context5.abrupt("return");
                case 2:
                  if (!(this.session.startSetupPhase() === 'city')) {
                    _context5.next = 15;
                    break;
                  }
                  code = (_this$setupCityHighli2 = this.setupCityHighlight) != null ? _this$setupCityHighli2 : (_this$session$setupHo = this.session.setupHomeCandidates()[0]) == null ? void 0 : _this$session$setupHo.code;
                  if (code) {
                    _context5.next = 7;
                    break;
                  }
                  this.pushAdvice('선택할 본거지 도시가 없습니다.');
                  return _context5.abrupt("return");
                case 7:
                  if (this.session.confirmSetupCity(code)) {
                    _context5.next = 10;
                    break;
                  }
                  this.pushAdvice('본거지 선택에 실패했습니다. 다른 도시를 고르십시오.');
                  return _context5.abrupt("return");
                case 10:
                  this.setupCityHighlight = code;
                  this.pushAdvice("\uBCF8\uAC70\uC9C0: " + code + " \u2014 \uC774\uC81C \uCD08\uAE30 \uC778\uC7AC\uB97C \uACE0\uB974\uC2ED\uC2DC\uC624.");
                  this.showStartSetupOverlay();
                  this.refreshHud();
                  return _context5.abrupt("return");
                case 15:
                  _context5.next = 17;
                  return this.session.commitStartSetup([].concat(this.session.officerPickSelection()));
                case 17:
                  (_this$startSetupOverl4 = this.startSetupOverlay) == null || _this$startSetupOverl4.hide();
                  (_this$cityPanel5 = this.cityPanel) == null || _this$cityPanel5.refresh();
                  this.refreshHud();
                  this.layoutSessionActionButtons();
                  this.pushAdvice('도시·인재 선택이 확정되었습니다. 게임을 시작하십시오.');
                  home = this.session.firstOwnedCityCode();
                  if (home) {
                    this.onCityClicked(home);
                    (_this$exclusiveUi13 = this.exclusiveUi) == null || _this$exclusiveUi13.showPanel('context');
                    this.refreshSelectSummary();
                  }
                case 24:
                case "end":
                  return _context5.stop();
              }
            }, _callee5, this);
          }));
          function onStartSetupNext() {
            return _onStartSetupNext.apply(this, arguments);
          }
          return onStartSetupNext;
        }();
        _proto.onStartSetupSkip = /*#__PURE__*/function () {
          var _onStartSetupSkip = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee6() {
            var _this$startSetupOverl5, _this$cityPanel6;
            var home, _this$exclusiveUi14;
            return _regeneratorRuntime().wrap(function _callee6$(_context6) {
              while (1) switch (_context6.prev = _context6.next) {
                case 0:
                  if (this.session) {
                    _context6.next = 2;
                    break;
                  }
                  return _context6.abrupt("return");
                case 2:
                  _context6.next = 4;
                  return this.session.skipStartSetup();
                case 4:
                  (_this$startSetupOverl5 = this.startSetupOverlay) == null || _this$startSetupOverl5.hide();
                  (_this$cityPanel6 = this.cityPanel) == null || _this$cityPanel6.refresh();
                  this.refreshHud();
                  this.layoutSessionActionButtons();
                  this.pushAdvice('기본 본거지·군주만으로 시작합니다.');
                  home = this.session.firstOwnedCityCode();
                  if (home) {
                    this.onCityClicked(home);
                    (_this$exclusiveUi14 = this.exclusiveUi) == null || _this$exclusiveUi14.showPanel('context');
                    this.refreshSelectSummary();
                  }
                case 11:
                case "end":
                  return _context6.stop();
              }
            }, _callee6, this);
          }));
          function onStartSetupSkip() {
            return _onStartSetupSkip.apply(this, arguments);
          }
          return onStartSetupSkip;
        }();
        _proto.updateEnterCityButtonState = function updateEnterCityButtonState() {
          if (!this.enterCityButton || !this.session) {
            this.enterCityEnabled = false;
            return;
          }
          var owned = this.canEnterSelectedCity();
          this.enterCityEnabled = owned;
          // Command rail keeps 임면 visible; dim when not owned (layoutLeftControlStack).
          this.enterCityButton.active = this.mode === 'map';
          this.layoutLeftControlStack();
        }

        /**
         * Command rail stays visible; foreign slots enable only for other cities.
         */;
        _proto.updateForeignCityMenu = function updateForeignCityMenu() {
          if (!this.foreignActionRoot || !this.session) {
            return;
          }
          this.foreignActionRoot.active = this.mode === 'map';
          this.layoutLeftControlStack();
          this.raiseOverlayNodes();
        }

        /** Session hook + UI stub for foreign-city actions (TOUCH/MOUSE_UP). */;
        _proto.onForeignCityAction = function onForeignCityAction(action) {
          var _view$ownerName2, _this$commandPanel2;
          if (!this.session || !this.strings) {
            return;
          }
          var target = this.session.getSelectedCity();
          if (!target || this.canEnterSelectedCity()) {
            return;
          }
          var stub = this.strings.map.foreignStub;
          var view = this.session.cityPanelView();
          var owner = (_view$ownerName2 = view.ownerName) != null ? _view$ownerName2 : this.strings.map.neutralOwner;
          console.log("[MapScene] foreignCityAction action=" + action + " target=" + target);
          if (action === 'info') {
            var _this$cityPanel7, _stub$infoBodyPrefix, _stub$infoBodySuffix;
            (_this$cityPanel7 = this.cityPanel) == null || _this$cityPanel7.refresh();
            var garrison = view.garrison.length > 0 ? view.garrison.map(function (g) {
              return g.name + "(#" + g.code + ")";
            }).join(', ') : '(없음)';
            var body = [(_stub$infoBodyPrefix = stub.infoBodyPrefix) != null ? _stub$infoBodyPrefix : '', "\uB3C4\uC2DC\uBA85: " + view.name + " (" + view.code + ")", this.strings.cityPanel.owner + ": " + owner, this.strings.cityPanel.population + ": " + view.population.toLocaleString('ko-KR'), this.strings.cityPanel.troops + ": " + view.troops.toLocaleString('ko-KR'), this.strings.cityPanel.gold + ": " + view.gold.toLocaleString('ko-KR'), this.strings.cityPanel.food + ": " + view.food.toLocaleString('ko-KR'), this.strings.cityPanel.morale + ": " + view.morale, this.strings.cityPanel.defense + ": " + view.defense, this.strings.cityPanel.commerce + ": " + view.commerce, this.strings.cityPanel.garrison + ": " + garrison, (_stub$infoBodySuffix = stub.infoBodySuffix) != null ? _stub$infoBodySuffix : ''].join('\n');
            this.openStubPanel(stub.infoTitle, body);
            this.pushAdvice(stub.infoTitle + ": " + view.name + " \xB7 \uC18C\uC720 " + owner);
            return;
          }
          if (action === 'diplomacy') {
            var _stub$diplomacyTitle, _stub$diplomacyBody;
            this.openStubPanel((_stub$diplomacyTitle = stub.diplomacyTitle) != null ? _stub$diplomacyTitle : '외교', [(_stub$diplomacyBody = stub.diplomacyBody) != null ? _stub$diplomacyBody : stub.diplomacy, '', "\uB300\uC0C1: " + view.name + " / \uC18C\uC720 " + owner, "\uC778\uAD6C " + view.population + " \xB7 \uBCD1\uB825 " + view.troops + " \xB7 \uBBFC\uC2EC " + view.morale].join('\n'));
            this.pushAdvice(stub.diplomacy);
            return;
          }
          if (action === 'recruit') {
            var _stub$recruitTitle, _stub$recruitBody;
            this.openStubPanel((_stub$recruitTitle = stub.recruitTitle) != null ? _stub$recruitTitle : '인재', [(_stub$recruitBody = stub.recruitBody) != null ? _stub$recruitBody : stub.recruit, '', "\uB300\uC0C1 \uB3C4\uC2DC: " + view.name, "\uD604\uC7AC \uC8FC\uB454: " + (view.garrison.map(function (g) {
              return g.name;
            }).join(', ') || '(없음)')].join('\n'));
            this.pushAdvice(stub.recruit);
            return;
          }
          // march / 전행 → queue 출진 from home toward selected city when possible.
          var home = this.session.firstOwnedCityCode();
          if (!home) {
            this.openStubPanel('계략·전행', stub.marchFailed);
            this.pushAdvice(stub.marchFailed);
            return;
          }
          var officers = this.session.cityOfficers(home);
          if (officers.length === 0) {
            this.openStubPanel('계략·전행', stub.marchNeedOfficer);
            this.pushAdvice(stub.marchNeedOfficer);
            return;
          }
          var ok = this.session.addCommand({
            type: '출진',
            cityCode: home,
            generalCode: officers[0].code,
            target: target
          });
          var msg = ok ? stub.marchQueued : stub.marchFailed;
          this.openStubPanel('계략·전행', [msg, '', "\uCD9C\uC9C4\uC9C0(\uD648): " + home, "\uB300\uC0C1: " + view.name + " (" + owner + ")", "\uC120\uBD09: " + officers[0].name, "\uBCD1\uB825(\uB300\uC0C1): " + view.troops.toLocaleString('ko-KR')].join('\n'));
          this.pushAdvice(msg);
          (_this$commandPanel2 = this.commandPanel) == null || _this$commandPanel2.refresh();
        };
        _proto.refreshSelectSummary = function refreshSelectSummary() {
          if (!this.session || !this.strings) {
            return;
          }
          var code = this.session.getSelectedCity();
          if (!code) {
            var _this$exclusiveUi15;
            if (this.selectSummaryLabel) {
              this.selectSummaryLabel.string = '';
            }
            if (((_this$exclusiveUi15 = this.exclusiveUi) == null ? void 0 : _this$exclusiveUi15.getKind()) === 'context') {
              this.exclusiveUi.closeAll();
            }
            refreshCityContextActions(this.cityContextCard, 'none');
            refreshCityContextCard(this.cityContextCard, null);
            this.updateEnterCityButtonState();
            this.updateForeignCityMenu();
            return;
          }
          var owned = this.canEnterSelectedCity();
          var gate = owned ? this.strings.map.enterAllowed : this.strings.map.enterDenied;
          if (this.selectSummaryLabel) {
            this.selectSummaryLabel.string = this.ownerLine(code) + " \xB7 " + gate;
            this.selectSummaryLabel.node.active = false; // visuals on CityContextCard only
          }

          var view = this.session.cityPanelView();
          if (this.cityContextCard) {
            var _this$exclusiveUi16, _view$ownerName3, _this$strings$map$con, _this$strings$map$con2, _this$exclusiveUi18;
            var garrison = view.garrison.length > 0 ? view.garrison.map(function (g) {
              return g.name;
            }).join(', ') : '없음';
            var showContext = this.mode === 'map' && ((_this$exclusiveUi16 = this.exclusiveUi) == null ? void 0 : _this$exclusiveUi16.getKind()) !== 'stub';
            refreshCityContextCard(this.cityContextCard, {
              name: view.name || code,
              owner: (_view$ownerName3 = view.ownerName) != null ? _view$ownerName3 : this.strings.map.neutralOwner,
              population: view.population,
              troops: view.troops,
              gold: view.gold,
              food: view.food,
              garrison: garrison,
              help: owned ? (_this$strings$map$con = this.strings.map.contextHelpOwned) != null ? _this$strings$map$con : '' : (_this$strings$map$con2 = this.strings.map.contextHelpForeign) != null ? _this$strings$map$con2 : ''
            }, {
              activate: false
            });
            // Context only when not in domestic/stub (mutual exclusion).
            if (showContext) {
              var _this$exclusiveUi17;
              (_this$exclusiveUi17 = this.exclusiveUi) == null || _this$exclusiveUi17.showPanel('context');
            } else if (this.cityContextCard.root.active && ((_this$exclusiveUi18 = this.exclusiveUi) == null ? void 0 : _this$exclusiveUi18.getKind()) === 'stub') {
              this.cityContextCard.root.active = false;
            }
            this.refreshContextActionRow(owned);
          }
          this.updateEnterCityButtonState();
          this.updateForeignCityMenu();
        }

        /** Runtime verify / smoke: prefer a player-owned city. */;
        _proto.pickEnterableCityCode = function pickEnterableCityCode() {
          var _this$session$firstOw2, _this$session15;
          return (_this$session$firstOw2 = (_this$session15 = this.session) == null ? void 0 : _this$session15.firstOwnedCityCode()) != null ? _this$session$firstOw2 : null;
        }

        /** Runtime verify: first non-owned city with territory. */;
        _proto.pickForeignCityCode = function pickForeignCityCode() {
          if (!this.session) {
            return null;
          }
          for (var _iterator9 = _createForOfIteratorHelperLoose(this.cityRenders), _step9; !(_step9 = _iterator9()).done;) {
            var city = _step9.value;
            if (!this.session.isCityOwnedByPlayer(city.code)) {
              return city.code;
            }
          }
          return null;
        }

        /** Runtime verify: home territory hex count (≥ HOME_MIN_HEXES). */;
        _proto.getHomeTerritoryHexCount = function getHomeTerritoryHexCount() {
          var _this$session16, _this$worldMap$cityTo, _this$worldMap$cityTo2;
          var home = (_this$session16 = this.session) == null ? void 0 : _this$session16.firstOwnedCityCode();
          if (!home || !this.worldMap) {
            return 0;
          }
          return (_this$worldMap$cityTo = (_this$worldMap$cityTo2 = this.worldMap.cityToHexes.get(home)) == null ? void 0 : _this$worldMap$cityTo2.length) != null ? _this$worldMap$cityTo : 0;
        }

        /** Runtime verify: enabled foreign action button count (expect 4 when other city selected). */;
        _proto.getForeignCityMenuButtonCount = function getForeignCityMenuButtonCount() {
          if (!this.isForeignCityMenuVisible()) {
            return 0;
          }
          return this.foreignActionButtons.filter(function (b) {
            return b.active;
          }).length;
        }

        /** True when a non-owned city is selected (rail foreign slots enabled). */;
        _proto.isForeignCityMenuVisible = function isForeignCityMenuVisible() {
          var _this$session17;
          return this.mode === 'map' && !!((_this$session17 = this.session) != null && _this$session17.getSelectedCity()) && !this.canEnterSelectedCity();
        }

        /**
         * Runtime verify: visible in-panel CityContext action buttons
         * (owned → 1, foreign → 4). Independent of left rail.
         */;
        _proto.getContextActionButtonCount = function getContextActionButtonCount() {
          var _this$cityContextCard12;
          if (!((_this$cityContextCard12 = this.cityContextCard) != null && _this$cityContextCard12.root.active) || !this.cityContextCard.actionRoot.active) {
            return 0;
          }
          var owned = this.cityContextCard.ownedActionButtons.filter(function (b) {
            return b.active;
          }).length;
          var foreign = this.cityContextCard.foreignActionButtons.filter(function (b) {
            return b.active;
          }).length;
          return owned + foreign;
        }

        /** Runtime verify: Label strings of active context action buttons. */;
        _proto.getContextActionButtonLabels = function getContextActionButtonLabels() {
          var _this$cityContextCard13;
          if (!((_this$cityContextCard13 = this.cityContextCard) != null && _this$cityContextCard13.root.active) || !this.cityContextCard.actionRoot.active) {
            return [];
          }
          var labels = [];
          var collect = function collect(btn) {
            if (!btn.active) {
              return;
            }
            var labelNode = btn.getChildByName('Label');
            var lab = labelNode == null ? void 0 : labelNode.getComponent(Label);
            if (lab != null && lab.string) {
              labels.push(String(lab.string));
            }
          };
          this.cityContextCard.ownedActionButtons.forEach(collect);
          this.cityContextCard.foreignActionButtons.forEach(collect);
          return labels;
        }

        /** Runtime assert: Context|Domestic|Stub active count must be 0 or 1. */;
        _proto.getActiveDetailPanelCount = function getActiveDetailPanelCount() {
          var _this$cityContextCard14, _this$domesticRoot3, _this$stubOverlay6;
          var n = 0;
          if ((_this$cityContextCard14 = this.cityContextCard) != null && _this$cityContextCard14.root.active) n += 1;
          if ((_this$domesticRoot3 = this.domesticRoot) != null && _this$domesticRoot3.active) n += 1;
          if ((_this$stubOverlay6 = this.stubOverlay) != null && _this$stubOverlay6.root.active) n += 1;
          return n;
        };
        _proto.getExclusivePanelKind = function getExclusivePanelKind() {
          var _this$exclusiveUi$get, _this$exclusiveUi19;
          return (_this$exclusiveUi$get = (_this$exclusiveUi19 = this.exclusiveUi) == null ? void 0 : _this$exclusiveUi19.getKind()) != null ? _this$exclusiveUi$get : 'none';
        };
        _proto.getDomesticMenuCount = function getDomesticMenuCount() {
          var _this$session$domesti, _this$session18;
          return (_this$session$domesti = (_this$session18 = this.session) == null ? void 0 : _this$session18.domesticCommandTypes().length) != null ? _this$session$domesti : 0;
        };
        _proto.getPendingDomesticCount = function getPendingDomesticCount() {
          return this.pendingDomestic.length;
        };
        _proto.onEndTurnClicked = /*#__PURE__*/function () {
          var _onEndTurnClicked = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee7() {
            var _this$cityPanel8, _this$generalList2, _this$commandPanel3;
            var log;
            return _regeneratorRuntime().wrap(function _callee7$(_context7) {
              while (1) switch (_context7.prev = _context7.next) {
                case 0:
                  if (!(!this.session || this.endingActive)) {
                    _context7.next = 2;
                    break;
                  }
                  return _context7.abrupt("return");
                case 2:
                  _context7.next = 4;
                  return this.session.endTurn();
                case 4:
                  log = _context7.sent;
                  this.buildWorldMap();
                  this.renderWorldHexes();
                  this.applyInitialScale();
                  this.raiseOverlayNodes();
                  this.refreshHud();
                  (_this$cityPanel8 = this.cityPanel) == null || _this$cityPanel8.refresh();
                  (_this$generalList2 = this.generalList) == null || _this$generalList2.refresh();
                  (_this$commandPanel3 = this.commandPanel) == null || _this$commandPanel3.refresh();
                  if (this.mode === 'domestic') {
                    this.refreshDomesticPanel();
                  } else {
                    this.refreshSelectSummary();
                  }
                  this.pushAdvice("\uD134 " + this.session.getTurn() + " \uC644\uB8CC");
                  this.showBattleResultsFromLog(log);
                  if (log.endResult === '승리' || log.endResult === '패배') {
                    this.showEndingPanel(log.endResult);
                  }
                case 17:
                case "end":
                  return _context7.stop();
              }
            }, _callee7, this);
          }));
          function onEndTurnClicked() {
            return _onEndTurnClicked.apply(this, arguments);
          }
          return onEndTurnClicked;
        }();
        _proto.onSaveClicked = function onSaveClicked() {
          if (!this.session) {
            return;
          }
          try {
            var _this$strings$map$sav3, _this$strings10;
            var saves = GameBootstrap.saveManager;
            if (!saves) {
              var _this$strings$map$sav2, _this$strings9;
              this.pushAdvice((_this$strings$map$sav2 = (_this$strings9 = this.strings) == null ? void 0 : _this$strings9.map.saveFailed) != null ? _this$strings$map$sav2 : '저장에 실패했습니다.');
              return;
            }
            saves.save(this.session.getState(), this.session.getState().scenarioId);
            this.pushAdvice((_this$strings$map$sav3 = (_this$strings10 = this.strings) == null ? void 0 : _this$strings10.map.saveDone) != null ? _this$strings$map$sav3 : '오토세이브에 저장했습니다.');
          } catch (_unused) {
            var _this$strings$map$sav4, _this$strings11;
            this.pushAdvice((_this$strings$map$sav4 = (_this$strings11 = this.strings) == null ? void 0 : _this$strings11.map.saveFailed) != null ? _this$strings$map$sav4 : '저장에 실패했습니다.');
          }
        }

        /** Leave map → WorldSelect to pick a world and start a fresh campaign. */;
        _proto.onNewGameClicked = function onNewGameClicked() {
          var _this$strings$map$new2, _this$strings12, _this$exclusiveUi20;
          // Autosave current progress first so [이어하기] can restore if needed.
          if (this.session && GameBootstrap.saveManager) {
            try {
              var state = this.session.getState();
              GameBootstrap.saveManager.save(state, state.scenarioId);
            } catch (_unused2) {
              // ignore — still allow leaving
            }
          }
          this.pushAdvice((_this$strings$map$new2 = (_this$strings12 = this.strings) == null ? void 0 : _this$strings12.map.newGameHint) != null ? _this$strings$map$new2 : '세계 선택으로 돌아갑니다. 세계를 고른 뒤 [새로 시작]을 누르십시오.');
          (_this$exclusiveUi20 = this.exclusiveUi) == null || _this$exclusiveUi20.closeAll();
          director.loadScene('WorldSelect');
        };
        _proto.showBattleResultsFromLog = function showBattleResultsFromLog(log) {
          var _this$strings$map$bat, _this$strings13, _this$strings$map$bat2, _this$strings14;
          var battles = log.results.filter(function (r) {
            return r.command.type === '출진' && r.battle;
          });
          if (battles.length === 0) {
            return;
          }
          var title = (_this$strings$map$bat = (_this$strings13 = this.strings) == null ? void 0 : _this$strings13.map.battleResultTitle) != null ? _this$strings$map$bat : '전투 결과 (자동 해석)';
          var hint = (_this$strings$map$bat2 = (_this$strings14 = this.strings) == null ? void 0 : _this$strings14.map.battleResultHint) != null ? _this$strings$map$bat2 : '전술 조작 화면은 없습니다. AutoBattle이 결과를 산출합니다.';
          var lines = battles.map(function (r, i) {
            var _r$command$target, _b$remainingWallHp;
            var b = r.battle;
            var outcomeKo = b.outcome === 'attacker_win' ? '공격 승리' : b.outcome === 'defender_win' ? '수비 승리' : '무승부';
            return ["[" + (i + 1) + "] " + ((_r$command$target = r.command.target) != null ? _r$command$target : '?') + " \u2014 " + outcomeKo, "  \uD134 " + b.turns + " \xB7 \uC544\uAD70 \uC794\uC5EC " + b.remainingAttackerTroops + " \xB7 \uC801 \uC794\uC5EC " + b.remainingDefenderTroops, "  \uC131\uBCBD HP " + ((_b$remainingWallHp = b.remainingWallHp) != null ? _b$remainingWallHp : 0), "  " + r.message].join('\n');
          });
          this.openStubPanel(title, hint + "\n\n" + lines.join('\n\n'));
        };
        _proto.showEndingPanel = function showEndingPanel(result) {
          var _this$strings$map$end, _this$strings15, _this$strings$map$end2, _this$strings16, _this$strings$map$end3, _this$strings17, _this$strings$map$end4, _this$strings18;
          this.endingActive = true;
          var title = result === '승리' ? (_this$strings$map$end = (_this$strings15 = this.strings) == null ? void 0 : _this$strings15.map.endingVictoryTitle) != null ? _this$strings$map$end : '승리' : (_this$strings$map$end2 = (_this$strings16 = this.strings) == null ? void 0 : _this$strings16.map.endingDefeatTitle) != null ? _this$strings$map$end2 : '패배';
          var body = result === '승리' ? (_this$strings$map$end3 = (_this$strings17 = this.strings) == null ? void 0 : _this$strings17.map.endingVictoryBody) != null ? _this$strings$map$end3 : '천하를 통일했습니다. 확인(X)을 누르면 세계 선택으로 돌아갑니다.' : (_this$strings$map$end4 = (_this$strings18 = this.strings) == null ? void 0 : _this$strings18.map.endingDefeatBody) != null ? _this$strings$map$end4 : '세력의 도시가 모두 사라졌습니다. 확인(X)을 누르면 세계 선택으로 돌아갑니다.';
          this.openStubPanel(title, body);
        };
        _proto.refreshHud = function refreshHud() {
          if (!this.session) {
            return;
          }
          var turn = this.session.getTurn();
          if (this.turnLabel) {
            this.turnLabel.string = "" + this.turnPrefix + turn;
          }
          if (this.playerCardTurnLabel && this.playerCardLordLabel && this.playerCardOrdersLabel && this.playerCardRankLabel) {
            var _faction$name;
            var factionId = this.session.getPlayerFaction();
            var faction = this.session.getState().factions.get(factionId);
            var planned = this.session.plannedCommands().length;
            var orders = Math.max(0, 6 - planned);
            refreshPlayerCardLabels({
              turnLabel: this.playerCardTurnLabel,
              lordLabel: this.playerCardLordLabel,
              ordersLabel: this.playerCardOrdersLabel,
              rankLabel: this.playerCardRankLabel
            }, {
              turn: turn,
              lordName: (_faction$name = faction == null ? void 0 : faction.name) != null ? _faction$name : '군주',
              orders: orders,
              rankLabel: '왕도\nLv.1'
            });
            if (this.playerCardGoldLabel) {
              var _faction$gold;
              this.playerCardGoldLabel.string = "" + ((_faction$gold = faction == null ? void 0 : faction.gold) != null ? _faction$gold : 0);
            }
            if (this.playerCardFoodLabel) {
              var _faction$food;
              this.playerCardFoodLabel.string = "" + ((_faction$food = faction == null ? void 0 : faction.food) != null ? _faction$food : 0);
            }
          }
          this.refreshMinimap();
        };
        _proto.setAdviceLogTab = function setAdviceLogTab(tab) {
          if (!this.adviceLogTabs || !this.statusLabel) {
            return;
          }
          this.adviceLogTabs.setTab(tab);
          if (tab === 'log') {
            this.statusLabel.string = this.logLines.length > 0 ? this.logLines.slice(-4).join(' · ') : '로그 없음';
          } else {
            this.statusLabel.string = this.adviceText;
          }
          this.layoutLeftControlStack();
        };
        _proto.pushAdvice = function pushAdvice(text) {
          var _this$adviceLogTabs2;
          this.adviceText = text;
          this.logLines.push(text);
          if (this.logLines.length > 40) {
            this.logLines.shift();
          }
          if (!this.statusLabel) {
            return;
          }
          if (((_this$adviceLogTabs2 = this.adviceLogTabs) == null ? void 0 : _this$adviceLogTabs2.getTab()) === 'log') {
            this.statusLabel.string = this.logLines.slice(-4).join(' · ');
          } else {
            this.statusLabel.string = text;
          }
        };
        _proto.refreshMinimap = function refreshMinimap() {
          var _this$worldMap$cityTo3;
          if (!this.minimapHud || !this.worldMap || !this.session) {
            return;
          }
          var home = this.session.firstOwnedCityCode();
          var ownHexes = home ? (_this$worldMap$cityTo3 = this.worldMap.cityToHexes.get(home)) != null ? _this$worldMap$cityTo3 : [] : [];
          this.minimapHud.refresh(this.worldMap, ownHexes, null);
        };
        _proto.getEndTurnLabel = function getEndTurnLabel() {
          return this.endTurnLabel;
        };
        _proto.getMode = function getMode() {
          return this.mode;
        }

        /** Current MapRoot uniform scale (pc_runtime_verify / probes). */;
        _proto.getMapScale = function getMapScale() {
          return this.mapScale;
        };
        return MapScene;
      }(Component), _class3.FOREIGN_ACTIONS = ['march', 'diplomacy', 'recruit', 'info'], _class3), (_descriptor = _applyDecoratedDescriptor(_class2.prototype, "turnLabel", [_dec2], {
        configurable: true,
        enumerable: true,
        writable: true,
        initializer: function initializer() {
          return null;
        }
      }), _descriptor2 = _applyDecoratedDescriptor(_class2.prototype, "mapRoot", [_dec3], {
        configurable: true,
        enumerable: true,
        writable: true,
        initializer: function initializer() {
          return null;
        }
      }), _descriptor3 = _applyDecoratedDescriptor(_class2.prototype, "cityPanel", [_dec4], {
        configurable: true,
        enumerable: true,
        writable: true,
        initializer: function initializer() {
          return null;
        }
      }), _descriptor4 = _applyDecoratedDescriptor(_class2.prototype, "generalList", [_dec5], {
        configurable: true,
        enumerable: true,
        writable: true,
        initializer: function initializer() {
          return null;
        }
      }), _descriptor5 = _applyDecoratedDescriptor(_class2.prototype, "commandPanel", [_dec6], {
        configurable: true,
        enumerable: true,
        writable: true,
        initializer: function initializer() {
          return null;
        }
      })), _class2)) || _class));

      /** Scene JSON may drop custom components on CLI build — attach at runtime. */
      function attachMapIfNeeded() {
        void GameBootstrap.start();
        var scene = director.getScene();
        if (!scene || scene.name !== 'Map') {
          return;
        }
        var canvas = scene.getChildByName('Canvas');
        if (canvas && !canvas.getComponent(MapScene)) {
          canvas.addComponent(MapScene);
        }
      }
      director.on(Director.EVENT_AFTER_SCENE_LAUNCH, attachMapIfNeeded);
      attachMapIfNeeded();
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/MapZoomPolicy.ts", ['cc'], function (exports) {
  var cclegacy;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
    }],
    execute: function () {
      exports({
        applyZoomFactor: applyZoomFactor,
        clampMapScale: clampMapScale,
        pinchZoomFactor: pinchZoomFactor,
        touchDistance: touchDistance,
        touchMidpoint: touchMidpoint,
        wheelZoomFactorFromDomDeltaY: wheelZoomFactorFromDomDeltaY,
        wheelZoomFactorFromScrollY: wheelZoomFactorFromScrollY,
        zoomRootPosition: zoomRootPosition
      });
      cclegacy._RF.push({}, "6880agj7J9DAozVCE5xxjSa", "MapZoomPolicy", undefined);
      /**
       * Pure zoom helpers for MapScene (wheel + pinch).
       * Shared by web-desktop and Android APK paths.
       */

      var MAP_SCALE_MIN = exports('MAP_SCALE_MIN', 0.35);
      var MAP_SCALE_MAX = exports('MAP_SCALE_MAX', 2.5);
      /** Multiplicative step per wheel notch (Cocos scrollY > 0 → zoom in). */
      var MAP_WHEEL_ZOOM_FACTOR = exports('MAP_WHEEL_ZOOM_FACTOR', 1.08);
      function clampMapScale(scale) {
        if (!Number.isFinite(scale)) {
          return 1;
        }
        return Math.min(MAP_SCALE_MAX, Math.max(MAP_SCALE_MIN, scale));
      }

      /** Cocos MOUSE_WHEEL: positive scrollY zooms in. */
      function wheelZoomFactorFromScrollY(scrollY) {
        if (!scrollY) {
          return 1;
        }
        return scrollY > 0 ? MAP_WHEEL_ZOOM_FACTOR : 1 / MAP_WHEEL_ZOOM_FACTOR;
      }

      /**
       * DOM / Playwright wheel: positive deltaY = scroll down → zoom out
       * (opposite sign convention from Cocos getScrollY).
       */
      function wheelZoomFactorFromDomDeltaY(deltaY) {
        if (!deltaY) {
          return 1;
        }
        return deltaY < 0 ? MAP_WHEEL_ZOOM_FACTOR : 1 / MAP_WHEEL_ZOOM_FACTOR;
      }
      function applyZoomFactor(currentScale, factor) {
        if (!Number.isFinite(factor) || factor <= 0) {
          return clampMapScale(currentScale);
        }
        return clampMapScale(currentScale * factor);
      }

      /** Pinch distance ratio; 1 when inputs are invalid. */
      function pinchZoomFactor(prevDistance, nextDistance) {
        if (!(prevDistance > 0) || !(nextDistance > 0) || !Number.isFinite(prevDistance) || !Number.isFinite(nextDistance)) {
          return 1;
        }
        return nextDistance / prevDistance;
      }

      /**
       * Keep the world point under `pivot` fixed when scale changes
       * (cursor- / pinch-midpoint-centered zoom).
       */
      function zoomRootPosition(rootX, rootY, oldScale, newScale, pivotX, pivotY) {
        if (!(oldScale > 0) || oldScale === newScale) {
          return {
            x: rootX,
            y: rootY
          };
        }
        var ratio = newScale / oldScale;
        return {
          x: pivotX - (pivotX - rootX) * ratio,
          y: pivotY - (pivotY - rootY) * ratio
        };
      }
      function touchDistance(a, b) {
        var dx = a.x - b.x;
        var dy = a.y - b.y;
        return Math.hypot(dx, dy);
      }
      function touchMidpoint(a, b) {
        return {
          x: (a.x + b.x) * 0.5,
          y: (a.y + b.y) * 0.5
        };
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/normalize.ts", ['cc', './worldRules.ts'], function (exports) {
  var cclegacy, resolveGeneralWorld, resolveOrigin, resolveCityWorld;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      resolveGeneralWorld = module.resolveGeneralWorld;
      resolveOrigin = module.resolveOrigin;
      resolveCityWorld = module.resolveCityWorld;
    }],
    execute: function () {
      exports({
        normalizeCity: normalizeCity,
        normalizeGeneral: normalizeGeneral
      });
      cclegacy._RF.push({}, "4f832qX5WRJ16DNgkwLQPH7", "normalize", undefined);
      function clampStat(value, warnings, code, field) {
        if (value === undefined || value === null) {
          return 0;
        }
        if (typeof value !== 'number' || Number.isNaN(value)) {
          warnings.push({
            code: code,
            message: field + " not numeric; using 0"
          });
          return 0;
        }
        if (value < 0 || value > 999) {
          warnings.push({
            code: code,
            message: field + "=" + value + " clamped to 0~999"
          });
          return Math.max(0, Math.min(999, value));
        }
        return value;
      }
      function normalizeGrade(grade, population) {
        if (grade === '대도시' || grade === '중도시' || grade === '소도시') {
          return grade;
        }
        if (population >= 30) {
          return '대도시';
        }
        if (population >= 10) {
          return '중도시';
        }
        return '소도시';
      }
      function normalizeGeneral(raw, rules, balance, warnings) {
        var _raw$이름, _raw$성별;
        var world = resolveGeneralWorld(raw, rules);
        var defaults = balance.defaults;
        return {
          code: raw.무장코드,
          name: (_raw$이름 = raw.이름) != null ? _raw$이름 : '',
          gender: (_raw$성별 = raw.성별) != null ? _raw$성별 : '',
          age: typeof raw.나이 === 'number' ? raw.나이 : 20,
          world: world,
          origin: resolveOrigin(raw, world, rules, defaults.unknownOrigin),
          race: raw.종족 && raw.종족.length > 0 ? raw.종족 : defaults.unknownRace,
          job: raw.직업 && raw.직업.length > 0 ? raw.직업 : defaults.unknownJob,
          stats: {
            force: clampStat(raw.무력, warnings, raw.무장코드, '무력'),
            intel: clampStat(raw.지력, warnings, raw.무장코드, '지력'),
            politics: clampStat(raw.정치, warnings, raw.무장코드, '정치'),
            charm: clampStat(raw.매력, warnings, raw.무장코드, '매력'),
            magic: clampStat(raw.법술, warnings, raw.무장코드, '법술'),
            science: clampStat(raw.과학, warnings, raw.무장코드, '과학'),
            stamina: clampStat(raw.내공, warnings, raw.무장코드, '내공')
          }
        };
      }
      function normalizeCity(raw, rules, balance, warnings) {
        var _raw$인구, _defaults$cityDefense, _defaults$cityDefense2, _raw$이름2, _raw$국가, _raw$국가2;
        var world = resolveCityWorld(raw.도시코드, rules);
        var grade = normalizeGrade(raw.등급, (_raw$인구 = raw.인구) != null ? _raw$인구 : 0);
        var defaults = balance.defaults;
        var defenseDefault = (_defaults$cityDefense = defaults.cityDefense[grade]) != null ? _defaults$cityDefense : 0;
        var commerceDefault = (_defaults$cityDefense2 = defaults.cityDefense[grade]) != null ? _defaults$cityDefense2 : 0;
        var defense = raw.방어;
        var commerce = raw.상업;
        if (defense === undefined || defense === null) {
          defense = defenseDefault;
        } else if (typeof defense !== 'number') {
          warnings.push({
            code: raw.도시코드,
            message: '방어 not numeric; using grade default'
          });
          defense = defenseDefault;
        }
        if (commerce === undefined || commerce === null) {
          commerce = commerceDefault;
        } else if (typeof commerce !== 'number') {
          warnings.push({
            code: raw.도시코드,
            message: '상업 not numeric; using grade default'
          });
          commerce = commerceDefault;
        }
        return {
          code: raw.도시코드,
          name: (_raw$이름2 = raw.이름) != null ? _raw$이름2 : '',
          region: raw.지역 && raw.지역.length > 0 ? raw.지역 : (_raw$국가 = raw.국가) != null ? _raw$국가 : '',
          country: (_raw$국가2 = raw.국가) != null ? _raw$국가2 : '',
          population: typeof raw.인구 === 'number' ? raw.인구 : 0,
          grade: grade,
          industry: raw.주산업 && raw.주산업.length > 0 ? raw.주산업 : defaults.cityIndustry,
          defense: defense,
          commerce: commerce,
          world: world
        };
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/OfficerPick.ts", ['cc'], function (exports) {
  var cclegacy;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
    }],
    execute: function () {
      cclegacy._RF.push({}, "92cc68IKnBL3rJRPC15cIab", "OfficerPick", undefined);
      /**
       * Sortable roster for initial officer pick (maxSelect from balance).
       */
      var OfficerPick = exports('OfficerPick', /*#__PURE__*/function () {
        function OfficerPick() {}
        OfficerPick.maxSelect = function maxSelect(balance) {
          var _balance$officerPick$, _balance$officerPick;
          return (_balance$officerPick$ = (_balance$officerPick = balance.officerPick) == null ? void 0 : _balance$officerPick.maxSelect) != null ? _balance$officerPick$ : 20;
        };
        OfficerPick.sort = function sort(generals, key, ascending) {
          var copy = generals.slice();
          var dir = ascending ? 1 : -1;
          copy.sort(function (a, b) {
            var _a$age, _b$age, _a$stats$key, _b$stats$key;
            var cmp = 0;
            switch (key) {
              case 'name':
                cmp = a.name.localeCompare(b.name);
                break;
              case 'code':
                cmp = a.code - b.code;
                break;
              case 'age':
                cmp = ((_a$age = a.age) != null ? _a$age : 0) - ((_b$age = b.age) != null ? _b$age : 0);
                break;
              default:
                cmp = ((_a$stats$key = a.stats[key]) != null ? _a$stats$key : 0) - ((_b$stats$key = b.stats[key]) != null ? _b$stats$key : 0);
                break;
            }
            if (cmp === 0) {
              cmp = a.code - b.code;
            }
            return cmp * dir;
          });
          return copy;
        };
        OfficerPick.clampSelection = function clampSelection(selected, lockedLord, balance) {
          var _balance$officerPick2;
          var max = this.maxSelect(balance);
          var set = new Set(selected);
          if (lockedLord != null && ((_balance$officerPick2 = balance.officerPick) == null ? void 0 : _balance$officerPick2.lordLocked) !== false) {
            set.add(lockedLord);
          }
          return [].concat(set).slice(0, max);
        };
        return OfficerPick;
      }());
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/OfficerPickOverlay.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './OfficerPick.ts', './SceneUiUtil.ts', './Rtk14HudBuilder.ts', './Rtk14UiTheme.ts', './DomesticScroll.ts'], function (exports) {
  var _createForOfIteratorHelperLoose, cclegacy, Node, Label, UITransform, OfficerPick, ensureLabel, ensurePanelButton, paintDomesticChrome, styleMenuSlatButton, ensureWatermarkTitle, rtkColor, RTK14, createDomesticScroll, clearScrollContent, layoutScrollColumn;
  return {
    setters: [function (module) {
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
    }, function (module) {
      cclegacy = module.cclegacy;
      Node = module.Node;
      Label = module.Label;
      UITransform = module.UITransform;
    }, function (module) {
      OfficerPick = module.OfficerPick;
    }, function (module) {
      ensureLabel = module.ensureLabel;
      ensurePanelButton = module.ensurePanelButton;
    }, function (module) {
      paintDomesticChrome = module.paintDomesticChrome;
      styleMenuSlatButton = module.styleMenuSlatButton;
    }, function (module) {
      ensureWatermarkTitle = module.ensureWatermarkTitle;
      rtkColor = module.rtkColor;
      RTK14 = module.RTK14;
    }, function (module) {
      createDomesticScroll = module.createDomesticScroll;
      clearScrollContent = module.clearScrollContent;
      layoutScrollColumn = module.layoutScrollColumn;
    }],
    execute: function () {
      exports({
        bindOfficerPickRowClicks: bindOfficerPickRowClicks,
        buildOfficerPickOverlay: buildOfficerPickOverlay
      });
      cclegacy._RF.push({}, "510e3I8wBJF5J+ep76ekvxi", "OfficerPickOverlay", undefined);
      var W = 720;
      var H = 520;

      /**
       * Fullscreen-ish pick UI: sort by stat, toggle up to maxSelect, confirm.
       * Caller wires confirm/cancel/sort buttons via returned node names.
       */
      function buildOfficerPickOverlay(parent, nodeName) {
        if (nodeName === void 0) {
          nodeName = 'OfficerPickOverlay';
        }
        var root = parent.getChildByName(nodeName);
        if (root) {
          root.destroy();
        }
        root = new Node(nodeName);
        parent.addChild(root);
        paintDomesticChrome(root, W, H);
        ensureWatermarkTitle(root, 'PickWm', '인재', 100);
        root.setPosition(0, 0, 0);
        root.active = false;
        var title = ensureLabel(root, 'PickTitle', '초기 인재 선택', 0, 20);
        title.node.setPosition(0, H / 2 - 36, 0);
        title.horizontalAlign = Label.HorizontalAlign.CENTER;
        title.color = rtkColor(RTK14.goldLight, 255);
        var countLabel = ensureLabel(root, 'PickCount', '0 / 20', 0, 14);
        countLabel.node.setPosition(0, H / 2 - 64, 0);
        countLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
        countLabel.color = rtkColor(RTK14.ink, 255);
        var hint = ensureLabel(root, 'PickHint', '능력치 정렬 후 최대 인원을 고르고 확정하십시오. 군주는 고정됩니다.', 0, 12);
        hint.node.setPosition(0, H / 2 - 88, 0);
        hint.horizontalAlign = Label.HorizontalAlign.CENTER;
        hint.color = rtkColor(RTK14.ink, 220);
        var hintUt = hint.node.getComponent(UITransform);
        if (hintUt) {
          hintUt.setContentSize(W - 40, 24);
        }

        // Sort buttons row
        var sortKeys = [{
          key: 'force',
          label: '무력'
        }, {
          key: 'intel',
          label: '지력'
        }, {
          key: 'politics',
          label: '정치'
        }, {
          key: 'charm',
          label: '매력'
        }, {
          key: 'name',
          label: '이름'
        }];
        sortKeys.forEach(function (s, i) {
          var btn = ensurePanelButton(root, "Sort_" + s.key, s.label, 0, 72, 26);
          styleMenuSlatButton(btn, s.label, 72, 26, false);
          btn.setPosition(-240 + i * 80, H / 2 - 120, 0);
        });
        var scroll = createDomesticScroll(root, 'PickScroll', W - 80, H - 220);
        scroll.root.setPosition(0, -20, 0);
        var confirmBtn = ensurePanelButton(root, 'PickConfirm', '확정', 0, 160, 36);
        styleMenuSlatButton(confirmBtn, '확정', 160, 36, true);
        confirmBtn.setPosition(-100, -H / 2 + 40, 0);
        var skipBtn = ensurePanelButton(root, 'PickSkip', '기본만', 0, 160, 36);
        styleMenuSlatButton(skipBtn, '기본만', 160, 36, false);
        skipBtn.setPosition(100, -H / 2 + 40, 0);
        var selected = new Set();
        var lockedLord = null;
        var maxSelect = 20;
        var api = {
          root: root,
          getSelected: function getSelected() {
            return [].concat(selected);
          },
          show: function show() {
            root.active = true;
          },
          hide: function hide() {
            root.active = false;
          },
          refresh: function refresh(opts) {
            selected = new Set(opts.selected);
            lockedLord = opts.lockedLord;
            maxSelect = opts.maxSelect;
            countLabel.string = selected.size + " / " + maxSelect;
            clearScrollContent(scroll.content);
            var sorted = OfficerPick.sort(opts.candidates, opts.sortKey, opts.ascending);
            for (var _iterator = _createForOfIteratorHelperLoose(sorted), _step; !(_step = _iterator()).done;) {
              var g = _step.value;
              var locked = lockedLord === g.code;
              var on = selected.has(g.code);
              var label = (on || locked ? '●' : '○') + " " + g.name + "  \uBB34" + g.stats.force + " \uC9C0" + g.stats.intel + " \uC815" + g.stats.politics + " \uB9E4" + g.stats.charm;
              var btn = ensurePanelButton(scroll.content, "Pick_" + g.code, label, 0, scroll.viewWidth - 8, 28, rtkColor(RTK14.boxFillDark, locked || on ? 245 : 200));
              styleMenuSlatButton(btn, label, scroll.viewWidth - 8, 28, on || locked);
              if (!locked) {
                var _code = g.code;
                // Binding left to MapScene via name lookup; store handler
                btn.name = "Pick_" + _code;
                btn.__pickCode = _code;
              }
            }
            layoutScrollColumn(scroll.content, scroll.viewWidth, 4);
          }
        };
        return api;
      }
      function bindOfficerPickRowClicks(overlay, bind, onToggle) {
        var _overlay$root$getChil;
        var content = (_overlay$root$getChil = overlay.root.getChildByName('PickScroll')) == null || (_overlay$root$getChil = _overlay$root$getChil.getChildByName('view')) == null ? void 0 : _overlay$root$getChil.getChildByName('content');
        if (!content) {
          var _scrollRoot$children$, _view$getChildByName;
          // DomesticScroll structure: PickScroll/view/content
          var scrollRoot = overlay.root.getChildByName('PickScroll');
          var view = (_scrollRoot$children$ = scrollRoot == null ? void 0 : scrollRoot.children.find(function (c) {
            return c.name === 'view';
          })) != null ? _scrollRoot$children$ : scrollRoot == null ? void 0 : scrollRoot.children[0];
          var cont = (_view$getChildByName = view == null ? void 0 : view.getChildByName('content')) != null ? _view$getChildByName : view == null ? void 0 : view.children[0];
          if (!cont) {
            return;
          }
          var _loop = function _loop() {
            var child = _step2.value;
            var code = Number(child.name.replace('Pick_', ''));
            if (!Number.isFinite(code)) {
              return 1; // continue
            }

            bind(child, function () {
              return onToggle(code);
            });
          };
          for (var _iterator2 = _createForOfIteratorHelperLoose(cont.children), _step2; !(_step2 = _iterator2()).done;) {
            if (_loop()) continue;
          }
          return;
        }
        var _loop2 = function _loop2() {
          var child = _step3.value;
          var code = Number(child.name.replace('Pick_', ''));
          if (!Number.isFinite(code)) {
            return 1; // continue
          }

          bind(child, function () {
            return onToggle(code);
          });
        };
        for (var _iterator3 = _createForOfIteratorHelperLoose(content.children), _step3; !(_step3 = _iterator3()).done;) {
          if (_loop2()) continue;
        }
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/OfficerPower.ts", ['cc'], function (exports) {
  var cclegacy;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
    }],
    execute: function () {
      exports({
        domesticEffectGain: domesticEffectGain,
        domesticStatTriple: domesticStatTriple,
        loyaltyFactor: loyaltyFactor,
        officerPower: officerPower
      });
      cclegacy._RF.push({}, "4c643wK5cVEWpFJSkHsXSnW", "OfficerPower", undefined);
      /** Domestic-only officer contribution (not used for recruit/persuade/poach). */
      /**
       * loyaltyFactor(loyalty) = 0.5 + 0.5 * (loyalty / 100)
       * officerPower = (s1*w1 + s2*w2 + s3*w3) * loyaltyFactor
       */
      function loyaltyFactor(loyalty, balance) {
        var _balance$officerPower, _balance$officerPower2, _balance$officerPower3, _balance$officerPower4;
        var base = (_balance$officerPower = balance == null || (_balance$officerPower2 = balance.officerPower) == null ? void 0 : _balance$officerPower2.loyaltyBase) != null ? _balance$officerPower : 0.5;
        var scale = (_balance$officerPower3 = balance == null || (_balance$officerPower4 = balance.officerPower) == null ? void 0 : _balance$officerPower4.loyaltyScale) != null ? _balance$officerPower3 : 0.5;
        var L = Math.max(0, Math.min(100, loyalty));
        return base + scale * (L / 100);
      }
      function officerPower(s1, s2, s3, loyalty, balance) {
        var _balance$officerPower5, _balance$officerPower6, _balance$officerPower7, _balance$officerPower8, _balance$officerPower9, _balance$officerPower10;
        var w1 = (_balance$officerPower5 = balance == null || (_balance$officerPower6 = balance.officerPower) == null ? void 0 : _balance$officerPower6.w1) != null ? _balance$officerPower5 : 0.5;
        var w2 = (_balance$officerPower7 = balance == null || (_balance$officerPower8 = balance.officerPower) == null ? void 0 : _balance$officerPower8.w2) != null ? _balance$officerPower7 : 0.25;
        var w3 = (_balance$officerPower9 = balance == null || (_balance$officerPower10 = balance.officerPower) == null ? void 0 : _balance$officerPower10.w3) != null ? _balance$officerPower9 : 0.25;
        return (s1 * w1 + s2 * w2 + s3 * w3) * loyaltyFactor(loyalty, balance);
      }

      /** Primary/secondary stats for domestic effect amount (50/25/25). */
      function domesticStatTriple(type, stats) {
        switch (type) {
          case '농업개발':
            return {
              s1: stats.politics,
              s2: stats.intel,
              s3: stats.charm
            };
          case '상업개발':
            return {
              s1: stats.politics,
              s2: stats.charm,
              s3: stats.intel
            };
          case '방어강화':
            return {
              s1: stats.science,
              s2: stats.intel,
              s3: stats.politics
            };
          case '치수':
            return {
              s1: stats.intel,
              s2: stats.politics,
              s3: stats.science
            };
          case '선정':
            return {
              s1: stats.charm,
              s2: stats.politics,
              s3: stats.intel
            };
          case '징병':
            return {
              s1: stats.politics,
              s2: stats.force,
              s3: stats.charm
            };
          case '훈련':
            return {
              s1: stats.force,
              s2: stats.intel,
              s3: stats.politics
            };
          case '포상':
            return {
              s1: stats.charm,
              s2: stats.politics,
              s3: stats.intel
            };
          case '시장거래':
            return {
              s1: stats.politics,
              s2: stats.charm,
              s3: stats.intel
            };
          case '첩보':
            return {
              s1: stats.intel,
              s2: stats.charm,
              s3: stats.force
            };
          case '무장보내기':
          case '물자보내기':
            return {
              s1: stats.politics,
              s2: stats.intel,
              s3: stats.charm
            };
          default:
            return null;
        }
      }
      function domesticEffectGain(type, stats, loyalty, balance) {
        var _eco$floodCoef, _eco$sootheCoef, _eco$trainCoef;
        var triple = domesticStatTriple(type, stats);
        if (!triple) {
          return 0;
        }
        var power = officerPower(triple.s1, triple.s2, triple.s3, loyalty, balance);
        var eco = balance.economy;
        switch (type) {
          case '농업개발':
            return Math.floor(power * eco.farmCoef);
          case '상업개발':
            return Math.floor(power * eco.tradeCoef);
          case '방어강화':
            return Math.floor(power * eco.defenseCoef);
          case '치수':
            return Math.floor(power * ((_eco$floodCoef = eco.floodCoef) != null ? _eco$floodCoef : 0.4));
          case '선정':
            return Math.floor(power * ((_eco$sootheCoef = eco.sootheCoef) != null ? _eco$sootheCoef : 0.05));
          case '훈련':
            return Math.floor(power * ((_eco$trainCoef = eco.trainCoef) != null ? _eco$trainCoef : 0.04));
          default:
            return Math.floor(power);
        }
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/OwnershipPartition.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './HexGrid.ts', './TerrainMove.ts'], function (exports) {
  var _createForOfIteratorHelperLoose, cclegacy, hexKey, hexNeighbors, hexDistance, terrainIsOwnable;
  return {
    setters: [function (module) {
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
    }, function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      hexKey = module.hexKey;
      hexNeighbors = module.hexNeighbors;
      hexDistance = module.hexDistance;
    }, function (module) {
      terrainIsOwnable = module.terrainIsOwnable;
    }],
    execute: function () {
      exports({
        expandCityToMinFromUnowned: expandCityToMinFromUnowned,
        partitionOwnedLand: partitionOwnedLand,
        placeSeeds: placeSeeds,
        populationNorm: populationNorm,
        pyramidExpectedMean: pyramidExpectedMean,
        pyramidSizeWeight: pyramidSizeWeight,
        resolveGeoZone: resolveGeoZone,
        sampleCityTargets: sampleCityTargets,
        samplePopWeightedPyramidSize: samplePopWeightedPyramidSize,
        samplePyramidSize: samplePyramidSize
      });
      cclegacy._RF.push({}, "cbdd1hliVNJb6SM9VARYecw", "OwnershipPartition", undefined);
      /** Typical catalog pop band used to normalize size bias (소~대도시). */
      var POP_NORM_MIN = exports('POP_NORM_MIN', 5);
      var POP_NORM_MAX = exports('POP_NORM_MAX', 60);

      /** Pyramid weight: size min heaviest … max lightest (∝ max+1−s). */
      function pyramidSizeWeight(size, minHexes, maxHexes) {
        if (size < minHexes || size > maxHexes) {
          return 0;
        }
        return Math.max(1, maxHexes + 1 - size);
      }
      function pyramidExpectedMean(minHexes, maxHexes) {
        var wSum = 0;
        var sw = 0;
        for (var s = minHexes; s <= maxHexes; s += 1) {
          var w = pyramidSizeWeight(s, minHexes, maxHexes);
          wSum += w;
          sw += s * w;
        }
        return wSum > 0 ? sw / wSum : minHexes;
      }

      /**
       * Map population → 0..1 within the catalog band.
       * Formula: clamp((pop − POP_NORM_MIN) / (POP_NORM_MAX − POP_NORM_MIN), 0, 1).
       */
      function populationNorm(population, minPop, maxPop) {
        if (minPop === void 0) {
          minPop = POP_NORM_MIN;
        }
        if (maxPop === void 0) {
          maxPop = POP_NORM_MAX;
        }
        if (!(population > 0) || maxPop <= minPop) {
          return 0;
        }
        return Math.max(0, Math.min(1, (population - minPop) / (maxPop - minPop)));
      }

      /**
       * Pyramid sample with population bias:
       * weight(s) = pyramid(s) × (1 + popNorm × 2 × sizeNorm)
       * → high pop favors larger clusters; low pop keeps small-heavy pyramid.
       */
      function samplePopWeightedPyramidSize(rng, minHexes, maxHexes, population) {
        if (population === void 0) {
          population = 0;
        }
        var bias = populationNorm(population);
        var span = Math.max(1, maxHexes - minHexes);
        var total = 0;
        var weights = [];
        for (var s = minHexes; s <= maxHexes; s += 1) {
          var base = pyramidSizeWeight(s, minHexes, maxHexes);
          var sizeNorm = (s - minHexes) / span;
          var w = base * (1 + bias * 2 * sizeNorm);
          weights.push(w);
          total += w;
        }
        if (total <= 0) {
          return minHexes;
        }
        var roll = rng.next() * total;
        for (var i = 0; i < weights.length; i += 1) {
          if (roll < weights[i]) {
            return minHexes + i;
          }
          roll -= weights[i];
        }
        return maxHexes;
      }
      function samplePyramidSize(rng, minHexes, maxHexes) {
        return samplePopWeightedPyramidSize(rng, minHexes, maxHexes, 0);
      }

      /**
       * Sample 3..10 pyramid (+ optional pop weight) targets.
       * Does NOT fill all land — leftover stays unowned.
       * Caps total claim so ownableLand keeps a residual unowned band.
       */
      function sampleCityTargets(codes, ownableCount, minHexes, maxHexes, rng, /** Keep at least this fraction of ownable land unowned, or full options. */
      unownedFractionOrOpts) {
        var _unownedFractionOrOpt, _opts$unownedFraction;
        if (unownedFractionOrOpts === void 0) {
          unownedFractionOrOpts = 0.35;
        }
        var opts = typeof unownedFractionOrOpts === 'number' ? {
          unownedFraction: unownedFractionOrOpts
        } : (_unownedFractionOrOpt = unownedFractionOrOpts) != null ? _unownedFractionOrOpt : {};
        var unownedFraction = (_opts$unownedFraction = opts.unownedFraction) != null ? _opts$unownedFraction : 0.35;
        var populations = opts.populations;
        var perCityMin = opts.perCityMin;
        var targets = new Map();
        if (codes.length === 0) {
          return targets;
        }
        var cityMinOf = function cityMinOf(code) {
          var override = perCityMin == null ? void 0 : perCityMin.get(code);
          return Math.max(minHexes, override != null ? override : minHexes);
        };
        for (var _iterator = _createForOfIteratorHelperLoose(codes), _step; !(_step = _iterator()).done;) {
          var _populations$get;
          var _c = _step.value;
          var cMin = cityMinOf(_c);
          var pop = (_populations$get = populations == null ? void 0 : populations.get(_c)) != null ? _populations$get : 0;
          targets.set(_c, samplePopWeightedPyramidSize(rng, cMin, maxHexes, pop));
        }
        var hardMin = 0;
        for (var _iterator2 = _createForOfIteratorHelperLoose(codes), _step2; !(_step2 = _iterator2()).done;) {
          var _c2 = _step2.value;
          hardMin += cityMinOf(_c2);
        }
        var maxClaim = Math.max(hardMin, Math.floor(ownableCount * (1 - Math.min(0.75, Math.max(0.15, unownedFraction)))));
        var sum = 0;
        for (var _iterator3 = _createForOfIteratorHelperLoose(codes), _step3; !(_step3 = _iterator3()).done;) {
          var _targets$get4;
          var _c3 = _step3.value;
          sum += (_targets$get4 = targets.get(_c3)) != null ? _targets$get4 : cityMinOf(_c3);
        }

        // Trim from largest if over budget (never below that city's min).
        var guard = 0;
        while (sum > maxClaim && guard < ownableCount * 4 + codes.length) {
          var _targets$get3;
          guard += 1;
          var overMin = codes.filter(function (c) {
            var _targets$get;
            return ((_targets$get = targets.get(c)) != null ? _targets$get : 0) > cityMinOf(c);
          });
          if (overMin.length === 0) {
            break;
          }
          var c = pickWeighted(overMin, function (code) {
            var _targets$get2;
            return Math.max(1, ((_targets$get2 = targets.get(code)) != null ? _targets$get2 : 0) - cityMinOf(code) + 1);
          }, rng);
          targets.set(c, ((_targets$get3 = targets.get(c)) != null ? _targets$get3 : 0) - 1);
          sum -= 1;
        }
        for (var _iterator4 = _createForOfIteratorHelperLoose(codes), _step4; !(_step4 = _iterator4()).done;) {
          var _targets$get5;
          var _c4 = _step4.value;
          var floor = cityMinOf(_c4);
          var cur = (_targets$get5 = targets.get(_c4)) != null ? _targets$get5 : 0;
          if (cur < floor) {
            targets.set(_c4, floor);
          }
        }
        return targets;
      }

      /**
       * Grow one city into adjacent unowned ownable land until minHexes.
       * Prefer plain, then desert; never claim mountains / owned hexes.
       * Returns final hex count for the city.
       */
      function expandCityToMinFromUnowned(cityCode, cityToHexes, hexToCity, ownableSet, terrain, minHexes, rng) {
        var owned = cityToHexes.get(cityCode);
        if (!owned || owned.length === 0) {
          return 0;
        }
        if (owned.length >= minHexes) {
          return owned.length;
        }
        var frontier = [];
        for (var _iterator5 = _createForOfIteratorHelperLoose(owned), _step5; !(_step5 = _iterator5()).done;) {
          var _h = _step5.value;
          pushFreeOwnableNeighbors(_h, hexToCity, ownableSet, frontier);
        }
        var guard = ownableSet.size * 3;
        while (owned.length < minHexes && frontier.length > 0 && guard > 0) {
          var _terrain$get3, _terrain$get4;
          guard -= 1;
          compactFrontier(frontier, hexToCity);
          if (frontier.length === 0) {
            break;
          }
          // Prefer plain over desert when expanding home territory.
          frontier.sort(function (a, b) {
            var _terrain$get, _terrain$get2;
            var ta = (_terrain$get = terrain.get(hexKey(a))) != null ? _terrain$get : 'plain';
            var tb = (_terrain$get2 = terrain.get(hexKey(b))) != null ? _terrain$get2 : 'plain';
            var score = function score(t) {
              return t === 'plain' ? 0 : t === 'desert' ? 1 : 2;
            };
            return score(ta) - score(tb);
          });
          var pickIdx = frontier[0] && ((_terrain$get3 = terrain.get(hexKey(frontier[0]))) != null ? _terrain$get3 : 'plain') === 'plain' ? 0 : rng.nextInt(0, frontier.length - 1);
          var pick = frontier.splice(pickIdx, 1)[0];
          var k = hexKey(pick);
          if (hexToCity.has(k) || !ownableSet.has(k) || !terrainIsOwnable((_terrain$get4 = terrain.get(k)) != null ? _terrain$get4 : 'plain')) {
            continue;
          }
          hexToCity.set(k, cityCode);
          owned.push(pick);
          pushFreeOwnableNeighbors(pick, hexToCity, ownableSet, frontier);
        }

        // Last resort: claim any remaining free ownable (not only adjacent) so home ≥ minHexes.
        if (owned.length < minHexes) {
          var free = [];
          ownableSet.forEach(function (k) {
            if (!hexToCity.has(k)) {
              var _k$split$map = k.split(',').map(Number),
                q = _k$split$map[0],
                r = _k$split$map[1];
              if (Number.isFinite(q) && Number.isFinite(r)) {
                free.push({
                  q: q,
                  r: r
                });
              }
            }
          });
          // Prefer hexes closer to current owned centroid.
          var sx = 0;
          var sy = 0;
          for (var _iterator6 = _createForOfIteratorHelperLoose(owned), _step6; !(_step6 = _iterator6()).done;) {
            var h = _step6.value;
            sx += h.q;
            sy += h.r;
          }
          var cx = sx / owned.length;
          var cy = sy / owned.length;
          free.sort(function (a, b) {
            var da = (a.q - cx) * (a.q - cx) + (a.r - cy) * (a.r - cy);
            var db = (b.q - cx) * (b.q - cx) + (b.r - cy) * (b.r - cy);
            return da - db;
          });
          for (var _i = 0, _free = free; _i < _free.length; _i++) {
            var _terrain$get5;
            var _pick = _free[_i];
            if (owned.length >= minHexes) {
              break;
            }
            var _k = hexKey(_pick);
            if (hexToCity.has(_k) || !terrainIsOwnable((_terrain$get5 = terrain.get(_k)) != null ? _terrain$get5 : 'plain')) {
              continue;
            }
            hexToCity.set(_k, cityCode);
            owned.push(_pick);
          }
        }
        return owned.length;
      }
      function resolveGeoZone(country, region) {
        var c = (country != null ? country : '').trim();
        var r = (region != null ? region : '').trim();
        if (/일본|japan/i.test(c) || /일본|규슈|간토|간사이|기내|무쓰|고슈/.test(r)) {
          return 'japan';
        }
        if (/한국|조선|고려|korea/i.test(c) || /한반도|고구려|신라|백제|충청/.test(r)) {
          return 'korea';
        }
        if (/인도|india/i.test(c) || /인도|갠지스|데칸|천축/.test(r)) {
          return 'india';
        }
        if (/베트남|태국|미얀마|캄보디아|말레이|인도네시아|동남아|참파|교지/i.test(c) || /교지|남해|안남|참파|동남아|인도차이나|교주/.test(r)) {
          return 'indochina';
        }
        if (/남해|교지|운남|광동|광서/.test(r)) {
          return 'indochina';
        }
        if (/서역|천축|인도/.test(r)) {
          return 'india';
        }
        if (/유럽|europe|로마|그리스/i.test(c) || /유럽/.test(r)) {
          return 'europe';
        }
        if (/아프리카|africa/i.test(c)) {
          return 'africa';
        }
        return 'china';
      }
      function placeSeeds(infos, ownable, landZone, terrain, rng) {
        var byZone = new Map();
        for (var _iterator7 = _createForOfIteratorHelperLoose(ownable), _step7; !(_step7 = _iterator7()).done;) {
          var _terrain$get6, _landZone$get, _byZone$get;
          var h = _step7.value;
          var k = hexKey(h);
          if (!terrainIsOwnable((_terrain$get6 = terrain.get(k)) != null ? _terrain$get6 : 'plain')) {
            continue;
          }
          var z = (_landZone$get = landZone.get(k)) != null ? _landZone$get : 'china';
          var list = (_byZone$get = byZone.get(z)) != null ? _byZone$get : [];
          list.push(h);
          byZone.set(z, list);
        }
        for (var _iterator8 = _createForOfIteratorHelperLoose(byZone.values()), _step8; !(_step8 = _iterator8()).done;) {
          var _list = _step8.value;
          shuffleInPlace(_list, rng);
        }
        var used = new Set();
        var seedList = [];
        var seeds = new Map();
        var zoneCursor = new Map();
        var idealSpacing = Math.max(2, Math.floor(Math.sqrt(ownable.length / Math.max(1, infos.length))));
        for (var _iterator9 = _createForOfIteratorHelperLoose(infos), _step9; !(_step9 = _iterator9()).done;) {
          var _ref, _pickSeedInZone;
          var info = _step9.value;
          var zone = resolveGeoZone(info.country, info.region);
          if (zone === 'china') {
            var roll = rng.nextInt(0, 99);
            if (roll < 6) {
              zone = 'india';
            } else if (roll < 12) {
              zone = 'indochina';
            }
          }
          var picked = (_ref = (_pickSeedInZone = pickSeedInZone(zone, byZone, zoneCursor, used, seedList, idealSpacing)) != null ? _pickSeedInZone : pickSeedInZone(zone, byZone, zoneCursor, used, seedList, Math.max(1, idealSpacing - 1))) != null ? _ref : pickAnyFree(ownable, used, terrain);
          if (picked) {
            used.add(hexKey(picked));
            seedList.push(picked);
            seeds.set(info.code, picked);
          }
        }
        return seeds;
      }

      /**
       * Grow cities to pyramid targets on ownable land only.
       * Remaining ownable + all mountains stay unowned (no full partition).
       */
      function partitionOwnedLand(ownable, seeds, targets, terrain, rng, minHexes) {
        var ownableSet = new Set(ownable.map(hexKey));
        var cityToHexes = new Map();
        var hexToCity = new Map();
        var frontier = new Map();
        for (var _iterator10 = _createForOfIteratorHelperLoose(seeds), _step10; !(_step10 = _iterator10()).done;) {
          var _step10$value = _step10.value,
            _code = _step10$value[0],
            seed = _step10$value[1];
          cityToHexes.set(_code, [seed]);
          hexToCity.set(hexKey(seed), _code);
          frontier.set(_code, []);
          pushFreeOwnableNeighbors(seed, hexToCity, ownableSet, frontier.get(_code));
        }
        var codes = Array.from(seeds.keys());
        growCitiesToward(codes, cityToHexes, hexToCity, frontier, ownableSet, rng, function (code, owned) {
          var _targets$get6;
          return owned.length < Math.min(minHexes, (_targets$get6 = targets.get(code)) != null ? _targets$get6 : minHexes);
        });
        growCitiesToward(codes, cityToHexes, hexToCity, frontier, ownableSet, rng, function (code, owned) {
          var _targets$get7;
          return owned.length < ((_targets$get7 = targets.get(code)) != null ? _targets$get7 : owned.length);
        });

        // Prefer claiming adjacent unowned before stealing from neighbors.
        claimUnownedToMin(cityToHexes, hexToCity, frontier, ownableSet, minHexes, rng);
        enforceMinTerritorySize(cityToHexes, hexToCity, ownableSet, minHexes);
        claimUnownedToMin(cityToHexes, hexToCity, frontier, ownableSet, minHexes, rng);
        // Last resort: relocate trapped seeds onto free clusters that can host minHexes.
        relocateUndersizedCities(cityToHexes, hexToCity, frontier, ownable, ownableSet, minHexes, rng);
        claimUnownedToMin(cityToHexes, hexToCity, frontier, ownableSet, minHexes, rng);
        enforceMinTerritorySize(cityToHexes, hexToCity, ownableSet, minHexes);
        var unownedLandHexes = [];
        // Caller merges mountains into unowned; here only leftover ownable.
        for (var _iterator11 = _createForOfIteratorHelperLoose(ownable), _step11; !(_step11 = _iterator11()).done;) {
          var h = _step11.value;
          if (!hexToCity.has(hexKey(h))) {
            unownedLandHexes.push(h);
          }
        }
        return {
          cityToHexes: cityToHexes,
          hexToCity: hexToCity,
          unownedLandHexes: unownedLandHexes,
          targets: targets
        };
      }

      /**
       * Move cities that cannot reach minHexes to a free ownable pocket with room.
       */
      function relocateUndersizedCities(cityToHexes, hexToCity, frontier, ownable, ownableSet, minHexes, rng) {
        var needy = Array.from(cityToHexes.entries()).filter(function (_ref2) {
          var hexes = _ref2[1];
          return hexes.length > 0 && hexes.length < minHexes;
        });
        if (needy.length === 0) {
          return;
        }
        for (var _iterator12 = _createForOfIteratorHelperLoose(needy), _step12; !(_step12 = _iterator12()).done;) {
          var _step12$value = _step12.value,
            _code2 = _step12$value[0],
            hexes = _step12$value[1];
          // Free current hexes.
          for (var _iterator13 = _createForOfIteratorHelperLoose(hexes), _step13; !(_step13 = _iterator13()).done;) {
            var h = _step13.value;
            hexToCity["delete"](hexKey(h));
          }
          cityToHexes.set(_code2, []);
          frontier.set(_code2, []);
          var pocket = findFreePocket(ownable, hexToCity, ownableSet, minHexes, rng);
          if (!pocket) {
            // Restore seed if nowhere to go (should be rare).
            if (hexes[0] && !hexToCity.has(hexKey(hexes[0]))) {
              cityToHexes.set(_code2, [hexes[0]]);
              hexToCity.set(hexKey(hexes[0]), _code2);
            }
            continue;
          }
          cityToHexes.set(_code2, [].concat(pocket));
          for (var _iterator14 = _createForOfIteratorHelperLoose(pocket), _step14; !(_step14 = _iterator14()).done;) {
            var _h2 = _step14.value;
            hexToCity.set(hexKey(_h2), _code2);
          }
          var front = [];
          for (var _iterator15 = _createForOfIteratorHelperLoose(pocket), _step15; !(_step15 = _iterator15()).done;) {
            var _h3 = _step15.value;
            pushFreeOwnableNeighbors(_h3, hexToCity, ownableSet, front);
          }
          frontier.set(_code2, front);
        }
      }
      function findFreePocket(ownable, hexToCity, ownableSet, minHexes, rng) {
        var free = ownable.filter(function (h) {
          return !hexToCity.has(hexKey(h));
        });
        shuffleInPlace(free, rng);
        for (var _iterator16 = _createForOfIteratorHelperLoose(free), _step16; !(_step16 = _iterator16()).done;) {
          var start = _step16.value;
          var pocket = [];
          var seen = new Set();
          var q = [start];
          seen.add(hexKey(start));
          while (q.length > 0 && pocket.length < minHexes) {
            var cur = q.shift();
            if (hexToCity.has(hexKey(cur))) {
              continue;
            }
            pocket.push(cur);
            for (var _iterator17 = _createForOfIteratorHelperLoose(hexNeighbors(cur)), _step17; !(_step17 = _iterator17()).done;) {
              var n = _step17.value;
              var k = hexKey(n);
              if (!ownableSet.has(k) || hexToCity.has(k) || seen.has(k)) {
                continue;
              }
              seen.add(k);
              q.push(n);
            }
          }
          if (pocket.length >= minHexes) {
            return pocket.slice(0, minHexes);
          }
        }
        return null;
      }

      /** Grow undersized cities into free ownable neighbors until minHexes. */
      function claimUnownedToMin(cityToHexes, hexToCity, frontier, ownableSet, minHexes, rng) {
        var codes = Array.from(cityToHexes.keys());
        var guard = ownableSet.size * 3;
        while (guard > 0) {
          guard -= 1;
          var progressed = false;
          shuffleInPlace(codes, rng);
          for (var _iterator18 = _createForOfIteratorHelperLoose(codes), _step18; !(_step18 = _iterator18()).done;) {
            var _code3 = _step18.value;
            var _owned = cityToHexes.get(_code3);
            if (_owned.length >= minHexes) {
              continue;
            }
            var front = frontier.get(_code3);
            if (!front) {
              front = [];
              frontier.set(_code3, front);
              for (var _iterator19 = _createForOfIteratorHelperLoose(_owned), _step19; !(_step19 = _iterator19()).done;) {
                var h = _step19.value;
                pushFreeOwnableNeighbors(h, hexToCity, ownableSet, front);
              }
            }
            compactFrontier(front, hexToCity);
            if (front.length === 0) {
              for (var _iterator20 = _createForOfIteratorHelperLoose(_owned), _step20; !(_step20 = _iterator20()).done;) {
                var _h4 = _step20.value;
                pushFreeOwnableNeighbors(_h4, hexToCity, ownableSet, front);
              }
              compactFrontier(front, hexToCity);
            }
            if (front.length === 0) {
              continue;
            }
            var pick = front.splice(rng.nextInt(0, front.length - 1), 1)[0];
            var k = hexKey(pick);
            if (hexToCity.has(k) || !ownableSet.has(k)) {
              continue;
            }
            hexToCity.set(k, _code3);
            _owned.push(pick);
            pushFreeOwnableNeighbors(pick, hexToCity, ownableSet, front);
            progressed = true;
          }
          if (!progressed) {
            break;
          }
        }
      }
      function growCitiesToward(codes, cityToHexes, hexToCity, frontier, ownableSet, rng, needsMore) {
        var guard = ownableSet.size * 4;
        while (guard > 0) {
          guard -= 1;
          var progressed = false;
          shuffleInPlace(codes, rng);
          for (var _iterator21 = _createForOfIteratorHelperLoose(codes), _step21; !(_step21 = _iterator21()).done;) {
            var _code4 = _step21.value;
            var _owned2 = cityToHexes.get(_code4);
            if (!needsMore(_code4, _owned2)) {
              continue;
            }
            var front = frontier.get(_code4);
            compactFrontier(front, hexToCity);
            if (front.length === 0) {
              continue;
            }
            var pick = front.splice(rng.nextInt(0, front.length - 1), 1)[0];
            var k = hexKey(pick);
            if (hexToCity.has(k) || !ownableSet.has(k)) {
              continue;
            }
            hexToCity.set(k, _code4);
            _owned2.push(pick);
            pushFreeOwnableNeighbors(pick, hexToCity, ownableSet, front);
            progressed = true;
          }
          if (!progressed) {
            break;
          }
        }
      }
      function enforceMinTerritorySize(cityToHexes, hexToCity, ownableSet, minHexes) {
        var guard = ownableSet.size * 6;
        while (guard > 0) {
          guard -= 1;
          var needy = Array.from(cityToHexes.entries()).filter(function (_ref3) {
            var hexes = _ref3[1];
            return hexes.length > 0 && hexes.length < minHexes;
          }).sort(function (a, b) {
            return a[1].length - b[1].length;
          });
          if (needy.length === 0) {
            return;
          }
          var transferred = false;
          var _loop = function _loop() {
              var _step22$value = _step22.value,
                code = _step22$value[0],
                hexes = _step22$value[1];
              var donor = findStealCandidate(code, hexes, cityToHexes, hexToCity, minHexes);
              if (!donor) {
                return 0; // continue
              }

              var hex = donor.hex,
                fromCode = donor.fromCode;
              var k = hexKey(hex);
              var fromList = cityToHexes.get(fromCode);
              var idx = fromList.findIndex(function (h) {
                return hexKey(h) === k;
              });
              if (idx < 0) {
                return 0; // continue
              }

              fromList.splice(idx, 1);
              hexes.push(hex);
              hexToCity.set(k, code);
              transferred = true;
              return 1; // break
            },
            _ret;
          for (var _iterator22 = _createForOfIteratorHelperLoose(needy), _step22; !(_step22 = _iterator22()).done;) {
            _ret = _loop();
            if (_ret === 0) continue;
            if (_ret === 1) break;
          }
          if (!transferred) {
            break;
          }
        }
      }
      function findStealCandidate(needyCode, needyHexes, cityToHexes, hexToCity, minHexes) {
        var cands = [];
        for (var _iterator23 = _createForOfIteratorHelperLoose(needyHexes), _step23; !(_step23 = _iterator23()).done;) {
          var h = _step23.value;
          for (var _iterator24 = _createForOfIteratorHelperLoose(hexNeighbors(h)), _step24; !(_step24 = _iterator24()).done;) {
            var _cityToHexes$get;
            var n = _step24.value;
            var k = hexKey(n);
            var fromCode = hexToCity.get(k);
            if (!fromCode || fromCode === needyCode) {
              continue;
            }
            var donorHexes = (_cityToHexes$get = cityToHexes.get(fromCode)) != null ? _cityToHexes$get : [];
            if (donorHexes.length <= minHexes) {
              continue;
            }
            if (!wouldRemainConnected(donorHexes, k)) {
              continue;
            }
            cands.push({
              hex: n,
              fromCode: fromCode,
              donorSize: donorHexes.length
            });
          }
        }
        if (cands.length === 0) {
          return null;
        }
        cands.sort(function (a, b) {
          return b.donorSize - a.donorSize;
        });
        return {
          hex: cands[0].hex,
          fromCode: cands[0].fromCode
        };
      }
      function wouldRemainConnected(hexes, removeKey) {
        if (hexes.length <= 1) {
          return false;
        }
        var remaining = hexes.filter(function (h) {
          return hexKey(h) !== removeKey;
        });
        if (remaining.length === 0) {
          return false;
        }
        var set = new Set(remaining.map(hexKey));
        var seen = new Set();
        var q = [remaining[0]];
        seen.add(hexKey(remaining[0]));
        while (q.length > 0) {
          var cur = q.shift();
          for (var _iterator25 = _createForOfIteratorHelperLoose(hexNeighbors(cur)), _step25; !(_step25 = _iterator25()).done;) {
            var n = _step25.value;
            var k = hexKey(n);
            if (!set.has(k) || seen.has(k)) {
              continue;
            }
            seen.add(k);
            q.push(n);
          }
        }
        return seen.size === remaining.length;
      }
      function pickSeedInZone(zone, byZone, zoneCursor, used, existingSeeds, minSpacing) {
        var order = [zone, 'china', 'indochina', 'india', 'korea', 'japan', 'central_asia', 'middle_east'];
        for (var _i2 = 0, _order = order; _i2 < _order.length; _i2++) {
          var _byZone$get2, _zoneCursor$get;
          var z = _order[_i2];
          var list = (_byZone$get2 = byZone.get(z)) != null ? _byZone$get2 : [];
          var start = (_zoneCursor$get = zoneCursor.get(z)) != null ? _zoneCursor$get : 0;
          for (var pass = 0; pass < 2; pass += 1) {
            var from = pass === 0 ? start : 0;
            var to = pass === 0 ? list.length : start;
            for (var i = from; i < to; i += 1) {
              var cand = list[i];
              if (used.has(hexKey(cand))) {
                continue;
              }
              if (minSpacing > 1 && !seedsFarEnough(cand, existingSeeds, minSpacing)) {
                continue;
              }
              zoneCursor.set(z, i + 1);
              return cand;
            }
          }
        }
        return null;
      }
      function seedsFarEnough(cand, existing, minSpacing) {
        for (var _iterator26 = _createForOfIteratorHelperLoose(existing), _step26; !(_step26 = _iterator26()).done;) {
          var s = _step26.value;
          if (hexDistance(cand, s) < minSpacing) {
            return false;
          }
        }
        return true;
      }
      function pickAnyFree(land, used, terrain) {
        for (var _iterator27 = _createForOfIteratorHelperLoose(land), _step27; !(_step27 = _iterator27()).done;) {
          var _terrain$get7;
          var h = _step27.value;
          var k = hexKey(h);
          if (used.has(k)) {
            continue;
          }
          if (!terrainIsOwnable((_terrain$get7 = terrain.get(k)) != null ? _terrain$get7 : 'plain')) {
            continue;
          }
          return h;
        }
        return null;
      }
      function pushFreeOwnableNeighbors(h, occupied, ownableSet, frontier) {
        var existing = new Set(frontier.map(hexKey));
        for (var _iterator28 = _createForOfIteratorHelperLoose(hexNeighbors(h)), _step28; !(_step28 = _iterator28()).done;) {
          var n = _step28.value;
          var k = hexKey(n);
          if (!ownableSet.has(k) || occupied.has(k) || existing.has(k)) {
            continue;
          }
          frontier.push(n);
          existing.add(k);
        }
      }
      function compactFrontier(front, occupied) {
        for (var i = front.length - 1; i >= 0; i -= 1) {
          if (occupied.has(hexKey(front[i]))) {
            front.splice(i, 1);
          }
        }
      }
      function pickWeighted(codes, weightOf, rng) {
        var total = 0;
        var weights = [];
        for (var _iterator29 = _createForOfIteratorHelperLoose(codes), _step29; !(_step29 = _iterator29()).done;) {
          var c = _step29.value;
          var w = Math.max(0, weightOf(c));
          weights.push(w);
          total += w;
        }
        if (total <= 0) {
          return codes[rng.nextInt(0, codes.length - 1)];
        }
        var roll = rng.nextInt(0, total - 1);
        for (var i = 0; i < codes.length; i += 1) {
          if (roll < weights[i]) {
            return codes[i];
          }
          roll -= weights[i];
        }
        return codes[codes.length - 1];
      }
      function shuffleInPlace(arr, rng) {
        for (var i = arr.length - 1; i > 0; i -= 1) {
          var j = rng.nextInt(0, i);
          var tmp = arr[i];
          arr[i] = arr[j];
          arr[j] = tmp;
        }
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/PlayerHomeCity.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './SeededRng.ts'], function (exports) {
  var _createForOfIteratorHelperLoose, cclegacy, SeededRng;
  return {
    setters: [function (module) {
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
    }, function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      SeededRng = module.SeededRng;
    }],
    execute: function () {
      exports({
        assignPlayerHomeCity: assignPlayerHomeCity,
        assignPlayerSingleHomeCity: assignPlayerSingleHomeCity,
        defaultPlayerFactionId: defaultPlayerFactionId,
        listPlayerHomeCandidates: listPlayerHomeCandidates
      });
      cclegacy._RF.push({}, "674abKqyy9JcKIJhA5X5VEw", "PlayerHomeCity", undefined);

      /**
       * Gameplay start rule: human faction keeps exactly one home city.
       * Other cities that were assigned to that faction become vacant (공백지):
       * - city.factionId → null
       * - garrison generals released to free pool (재야)
       * - city.troops / food remain on the vacant city
       * AI factions keep their full scenario assignments.
       */
      function listPlayerHomeCandidates(state, playerFactionId) {
        return Array.from(state.cities.values()).filter(function (c) {
          return c.factionId === playerFactionId;
        }).map(function (c) {
          return c.code;
        }).sort(function (a, b) {
          return a.localeCompare(b);
        });
      }

      /** Explicit home city (도시 선택). Returns null if code is not owned by player. */
      function assignPlayerHomeCity(state, playerFactionId, homeCode) {
        var owned = Array.from(state.cities.values()).filter(function (c) {
          return c.factionId === playerFactionId;
        });
        if (owned.length === 0) {
          return null;
        }
        var home = owned.find(function (c) {
          return c.code === homeCode;
        });
        if (!home) {
          return null;
        }
        for (var _iterator = _createForOfIteratorHelperLoose(owned), _step; !(_step = _iterator()).done;) {
          var city = _step.value;
          if (city.code === home.code) {
            continue;
          }
          vacateFormerPlayerCity(state, city.code, playerFactionId);
        }
        var faction = state.getFaction(playerFactionId);
        if (faction) {
          faction.cities = [home.code];
        }
        // Ensure lord is at home if present in catalog/state
        var lord = faction == null ? void 0 : faction.leaderCode;
        if (lord != null) {
          var g = state.getGeneral(lord);
          if (g && (g.factionId === playerFactionId || g.factionId === null)) {
            g.factionId = playerFactionId;
            g.cityCode = home.code;
            g.status = '대기';
            if (!home.garrison.includes(lord)) {
              home.garrison.push(lord);
            }
          }
        }
        return home.code;
      }

      /** Random home among player-owned scenario cities (fallback / 「기본만」). */
      function assignPlayerSingleHomeCity(state, playerFactionId, rngSeed) {
        if (rngSeed === void 0) {
          rngSeed = state.rngSeed;
        }
        var codes = listPlayerHomeCandidates(state, playerFactionId);
        if (codes.length === 0) {
          return null;
        }
        var rng = new SeededRng(rngSeed >>> 0 ^ 0xA5A51234);
        var homeCode = codes[rng.nextInt(0, codes.length - 1)];
        return assignPlayerHomeCity(state, playerFactionId, homeCode);
      }
      function vacateFormerPlayerCity(state, cityCode, playerFactionId) {
        var city = state.getCity(cityCode);
        if (!city || city.factionId !== playerFactionId) {
          return;
        }
        for (var _iterator2 = _createForOfIteratorHelperLoose(city.garrison.slice()), _step2; !(_step2 = _iterator2()).done;) {
          var gCode = _step2.value;
          var g = state.getGeneral(gCode);
          if (g && g.factionId === playerFactionId) {
            g.factionId = null;
            g.cityCode = null;
            g.status = '재야';
            g.hidden = false;
          }
        }
        city.garrison = [];
        city.factionId = null;
      }

      /** First scenario faction id (sorted). Uses Array.from — spread iterators break in web-desktop bundle. */
      function defaultPlayerFactionId(state) {
        var _ids$;
        var ids = Array.from(state.factions.keys()).sort();
        return (_ids$ = ids[0]) != null ? _ids$ : 'f01';
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/Recovery.ts", ['cc'], function (exports) {
  var cclegacy;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
    }],
    execute: function () {
      cclegacy._RF.push({}, "0d47fxG6XlP2aqQcm6ACawK", "Recovery", undefined);
      /**
       * City garrison troop recovery + injury HP recovery.
       * 병력 회복량 = 민심/100 × 최대병력 × troopRecoveryBase × recoveryRate
       *
       * injuryHpRecovery is called from Economy.settle when
       * turn_rules.settle.applyInjuryRecovery === true (default on).
       * Full HP (내공) clears status 부상 → 대기.
       */
      var Recovery = exports('Recovery', /*#__PURE__*/function () {
        function Recovery() {}
        Recovery.troopRecoveryAmount = function troopRecoveryAmount(morale, troopMax, troopRecoveryBase, recoveryRate) {
          return Math.floor(morale / 100 * troopMax * troopRecoveryBase * recoveryRate);
        }

        /** Per-turn HP gain for injured generals: floor(내공 × 0.05 × recoveryRate). */;
        Recovery.injuryHpRecovery = function injuryHpRecovery(stamina, recoveryRate) {
          return Math.floor(stamina * 0.05 * recoveryRate);
        };
        return Recovery;
      }());
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/Recruit.ts", ['cc', './DomesticBudget.ts', './EnvoyScore.ts'], function (exports) {
  var cclegacy, canSpendDomesticAction, envoyScore, recruitRate, recruitGoldCost;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      canSpendDomesticAction = module.canSpendDomesticAction;
    }, function (module) {
      envoyScore = module.envoyScore;
      recruitRate = module.recruitRate;
      recruitGoldCost = module.recruitGoldCost;
    }],
    execute: function () {
      cclegacy._RF.push({}, "59d2bofYnhHS5zaiJXn1MB7", "Recruit", undefined);

      /**
       * Recruit (등용): 재야 (free pool) only.
       * Rate = envoyScore * K - (targetLoyalty/100)*L  (charm 50 / intel 25 / politics 25).
       */
      var Recruit = exports('Recruit', /*#__PURE__*/function () {
        function Recruit() {}
        /** @deprecated Prefer previewRate / EnvoyScore. Kept for transitional tests. */
        Recruit.successRate = function successRate(charm, _cityMorale, targetLoyalty, balance, intel, politics) {
          if (intel === void 0) {
            intel = 0;
          }
          if (politics === void 0) {
            politics = 0;
          }
          var score = envoyScore(charm, intel, politics, balance);
          return recruitRate(score, targetLoyalty, balance);
        };
        Recruit.previewRate = function previewRate(charm, intel, politics, targetLoyalty, balance) {
          return recruitRate(envoyScore(charm, intel, politics, balance), targetLoyalty, balance);
        };
        Recruit.apply = function apply(state, cmd, balance, rng, alreadyRecruitedFaction) {
          var _balance$envoy$failLo, _balance$envoy, _balance$envoy$loyalt, _balance$envoy2;
          if (cmd.type !== '등용') {
            return {
              command: cmd,
              ok: false,
              message: 'not recruit command'
            };
          }
          if (alreadyRecruitedFaction.has(cmd.factionId)) {
            return {
              command: cmd,
              ok: false,
              message: 'faction already recruited this turn'
            };
          }
          if (!cmd.cityCode || cmd.generalCode === undefined || !cmd.target) {
            return {
              command: cmd,
              ok: false,
              message: '등용 requires generalCode, cityCode, target'
            };
          }
          var city = state.getCity(cmd.cityCode);
          if (!city || city.factionId !== cmd.factionId) {
            return {
              command: cmd,
              ok: false,
              message: 'invalid recruit city'
            };
          }
          if (!canSpendDomesticAction(city.actionsLeft)) {
            return {
              command: cmd,
              ok: false,
              message: 'no domestic actions left'
            };
          }
          var officer = state.getGeneral(cmd.generalCode);
          var officerCat = state.generalCatalog.get(cmd.generalCode);
          if (!officer || !officerCat || officer.cityCode !== city.code) {
            return {
              command: cmd,
              ok: false,
              message: 'officer not in city'
            };
          }
          if (officer.status !== '대기') {
            return {
              command: cmd,
              ok: false,
              message: 'officer status blocks recruit'
            };
          }
          var targetCode = Number(cmd.target);
          if (Number.isNaN(targetCode)) {
            return {
              command: cmd,
              ok: false,
              message: 'invalid target general code'
            };
          }
          var target = state.getGeneral(targetCode);
          var targetCat = state.generalCatalog.get(targetCode);
          if (!target || !targetCat) {
            return {
              command: cmd,
              ok: false,
              message: "unknown target " + targetCode
            };
          }
          if (target.factionId !== null) {
            return {
              command: cmd,
              ok: false,
              message: 'target already has a faction (free pool only)'
            };
          }
          if (target.status === '은닉' || target.hidden) {
            return {
              command: cmd,
              ok: false,
              message: 'target is hidden; search first'
            };
          }
          if (target.status !== '재야' && target.status !== '대기') {
            return {
              command: cmd,
              ok: false,
              message: 'target not in free pool (재야)'
            };
          }
          var cost = recruitGoldCost(targetCat.stats.charm, targetCat.stats.force, balance);
          if (city.gold < cost) {
            return {
              command: cmd,
              ok: false,
              message: "insufficient gold for recruit (need " + cost + ")"
            };
          }
          var rate = this.previewRate(officerCat.stats.charm, officerCat.stats.intel, officerCat.stats.politics, target.loyalty, balance);
          city.gold -= cost;
          city.actionsLeft -= 1;
          alreadyRecruitedFaction.add(cmd.factionId);
          var roll = rng.next();
          if (roll < rate) {
            target.factionId = cmd.factionId;
            target.cityCode = city.code;
            target.loyalty = balance.gameState.initialLoyalty;
            target.status = '대기';
            target.hidden = false;
            if (!city.garrison.includes(targetCode)) {
              city.garrison.push(targetCode);
            }
            return {
              command: cmd,
              ok: true,
              message: "\uB4F1\uC6A9 success target=" + targetCode + " rate=" + rate.toFixed(3) + " roll=" + roll.toFixed(3) + " cost=" + cost
            };
          }
          var failGain = (_balance$envoy$failLo = (_balance$envoy = balance.envoy) == null ? void 0 : _balance$envoy.failLoyaltyGain) != null ? _balance$envoy$failLo : balance.recruit.failLoyaltyGain;
          var loyaltyMax = (_balance$envoy$loyalt = (_balance$envoy2 = balance.envoy) == null ? void 0 : _balance$envoy2.loyaltyMax) != null ? _balance$envoy$loyalt : balance.recruit.loyaltyMax;
          target.loyalty = Math.min(loyaltyMax, target.loyalty + failGain);
          return {
            command: cmd,
            ok: false,
            message: "\uB4F1\uC6A9 failed target=" + targetCode + " rate=" + rate.toFixed(3) + " roll=" + roll.toFixed(3) + " loyalty=" + target.loyalty
          };
        };
        return Recruit;
      }());
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/RoadGraph.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './HexGrid.ts', './TerrainMove.ts'], function (exports) {
  var _createForOfIteratorHelperLoose, cclegacy, hexKey, hexNeighbors, hexDistance, terrainBlocksTravel, terrainMoveCost;
  return {
    setters: [function (module) {
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
    }, function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      hexKey = module.hexKey;
      hexNeighbors = module.hexNeighbors;
      hexDistance = module.hexDistance;
    }, function (module) {
      terrainBlocksTravel = module.terrainBlocksTravel;
      terrainMoveCost = module.terrainMoveCost;
    }],
    execute: function () {
      exports({
        buildRoadGraph: buildRoadGraph,
        pathMoveCost: pathMoveCost,
        roadCrossesMountain: roadCrossesMountain
      });
      cclegacy._RF.push({}, "68ae5bDrWhGRrnz9omWZcg6", "RoadGraph", undefined);
      /**
       * Build stone/dirt roads between nearby cities.
       * Mountains block; desert is passable at moveCost 2.
       */
      function buildRoadGraph(cityToHexes, terrain, landSet, nearest) {
        if (nearest === void 0) {
          nearest = 2;
        }
        var seeds = new Map();
        for (var _iterator = _createForOfIteratorHelperLoose(cityToHexes), _step; !(_step = _iterator()).done;) {
          var _step$value = _step.value,
            code = _step$value[0],
            hexes = _step$value[1];
          if (hexes.length > 0) {
            seeds.set(code, hexes[0]);
          }
        }
        var codes = Array.from(seeds.keys()).sort(function (a, b) {
          return a.localeCompare(b);
        });
        var roads = [];
        var roadKeySet = new Set();
        var linked = new Set();
        var _loop = function _loop() {
          var a = _step2.value;
          var sa = seeds.get(a);
          var neighbors = codes.filter(function (b) {
            return b !== a;
          }).map(function (b) {
            return {
              b: b,
              d: hexDistance(sa, seeds.get(b))
            };
          }).sort(function (x, y) {
            return x.d - y.d || x.b.localeCompare(y.b);
          }).slice(0, nearest);
          for (var _iterator4 = _createForOfIteratorHelperLoose(neighbors), _step4; !(_step4 = _iterator4()).done;) {
            var b = _step4.value.b;
            var edgeKey = a < b ? a + "|" + b : b + "|" + a;
            if (linked.has(edgeKey)) {
              continue;
            }
            var path = findPath(sa, seeds.get(b), terrain, landSet);
            if (!path) {
              continue;
            }
            linked.add(edgeKey);
            roads.push({
              fromCity: a,
              toCity: b,
              hexes: path.hexes,
              cost: path.cost
            });
            for (var _iterator5 = _createForOfIteratorHelperLoose(path.hexes), _step5; !(_step5 = _iterator5()).done;) {
              var _terrain$get;
              var _h = _step5.value;
              var _k = hexKey(_h);
              var kind = (_terrain$get = terrain.get(_k)) != null ? _terrain$get : 'plain';
              if (terrainBlocksTravel(kind)) {
                continue;
              }
              roadKeySet.add(_k);
            }
          }
        };
        for (var _iterator2 = _createForOfIteratorHelperLoose(codes), _step2; !(_step2 = _iterator2()).done;) {
          _loop();
        }
        var roadHexes = [];
        var seen = new Set();
        for (var _i = 0, _roads = roads; _i < _roads.length; _i++) {
          var r = _roads[_i];
          for (var _iterator3 = _createForOfIteratorHelperLoose(r.hexes), _step3; !(_step3 = _iterator3()).done;) {
            var h = _step3.value;
            var k = hexKey(h);
            if (seen.has(k) || !roadKeySet.has(k)) {
              continue;
            }
            seen.add(k);
            roadHexes.push(h);
          }
        }
        return {
          roads: roads,
          roadHexes: roadHexes
        };
      }

      /**
       * Hex path cost between two cells (for Move/Road logic).
       * Returns null if blocked (no path avoiding mountains).
       */
      function pathMoveCost(from, to, terrain, landSet) {
        var path = findPath(from, to, terrain, landSet);
        return path ? path.cost : null;
      }
      function findPath(start, goal, terrain, landSet) {
        var _dist$get3;
        var startKey = hexKey(start);
        var goalKey = hexKey(goal);
        if (startKey === goalKey) {
          return {
            hexes: [start],
            cost: 0
          };
        }
        var dist = new Map();
        var cameFrom = new Map();
        var open = [{
          h: start,
          k: startKey,
          d: 0
        }];
        dist.set(startKey, 0);
        var guard = landSet.size * 4 + 8;
        while (open.length > 0 && guard > 0) {
          var _dist$get;
          guard -= 1;
          var bestIdx = 0;
          for (var i = 1; i < open.length; i += 1) {
            if (open[i].d < open[bestIdx].d) {
              bestIdx = i;
            }
          }
          var _cur = open.splice(bestIdx, 1)[0];
          if (_cur.k === goalKey) {
            break;
          }
          if (((_dist$get = dist.get(_cur.k)) != null ? _dist$get : Number.POSITIVE_INFINITY) < _cur.d) {
            continue;
          }
          for (var _iterator6 = _createForOfIteratorHelperLoose(hexNeighbors(_cur.h)), _step6; !(_step6 = _iterator6()).done;) {
            var _terrain$get2, _dist$get2;
            var n = _step6.value;
            var nk = hexKey(n);
            if (!landSet.has(nk)) {
              continue;
            }
            var kind = (_terrain$get2 = terrain.get(nk)) != null ? _terrain$get2 : 'plain';
            if (terrainBlocksTravel(kind)) {
              continue;
            }
            var step = terrainMoveCost(kind);
            var nd = _cur.d + step;
            if (nd < ((_dist$get2 = dist.get(nk)) != null ? _dist$get2 : Number.POSITIVE_INFINITY)) {
              dist.set(nk, nd);
              cameFrom.set(nk, _cur.h);
              open.push({
                h: n,
                k: nk,
                d: nd
              });
            }
          }
        }
        if (!dist.has(goalKey)) {
          return null;
        }
        var hexes = [];
        var cur = goal;
        var seen = new Set();
        while (cur && !seen.has(hexKey(cur))) {
          var ck = hexKey(cur);
          seen.add(ck);
          hexes.push(cur);
          if (ck === startKey) {
            break;
          }
          cur = cameFrom.get(ck);
        }
        hexes.reverse();
        if (hexes.length === 0 || hexKey(hexes[0]) !== startKey) {
          return null;
        }
        return {
          hexes: hexes,
          cost: (_dist$get3 = dist.get(goalKey)) != null ? _dist$get3 : 0
        };
      }

      /** True if any road hex sits on a mountain (should be false after pathfinding). */
      function roadCrossesMountain(roads, terrain) {
        for (var _iterator7 = _createForOfIteratorHelperLoose(roads), _step7; !(_step7 = _iterator7()).done;) {
          var r = _step7.value;
          for (var _iterator8 = _createForOfIteratorHelperLoose(r.hexes), _step8; !(_step8 = _iterator8()).done;) {
            var _terrain$get3;
            var h = _step8.value;
            if (terrainBlocksTravel((_terrain$get3 = terrain.get(hexKey(h))) != null ? _terrain$get3 : 'plain')) {
              return true;
            }
          }
        }
        return false;
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/Rtk14HudBuilder.ts", ['cc', './SceneUiUtil.ts', './Rtk14UiTheme.ts', './Rtk14UiTextures.ts', './InfoBoxText.ts'], function (exports) {
  var cclegacy, Node, Layers, UITransform, Graphics, Label, ensureLabel, forwardButtonLabelHits, paintPanelButton, ensurePanelButton, paintPortraitRing, rtkColor, RTK14, applyInkLabel, applyGoldLabel, paintGoldDisc, paintMenuSlat, paintAdviceBar, formatRtkDate, paintParchmentPanel, applyUiSprite, applyFantasyBox, clearNodeGraphics, resolveUiTextInset, UI_TEXT_INSET, infoBoxLabelLayout, UI_FONT_MIN, UI_TEXT_INSET_MIN;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
      Node = module.Node;
      Layers = module.Layers;
      UITransform = module.UITransform;
      Graphics = module.Graphics;
      Label = module.Label;
    }, function (module) {
      ensureLabel = module.ensureLabel;
      forwardButtonLabelHits = module.forwardButtonLabelHits;
      paintPanelButton = module.paintPanelButton;
      ensurePanelButton = module.ensurePanelButton;
    }, function (module) {
      paintPortraitRing = module.paintPortraitRing;
      rtkColor = module.rtkColor;
      RTK14 = module.RTK14;
      applyInkLabel = module.applyInkLabel;
      applyGoldLabel = module.applyGoldLabel;
      paintGoldDisc = module.paintGoldDisc;
      paintMenuSlat = module.paintMenuSlat;
      paintAdviceBar = module.paintAdviceBar;
      formatRtkDate = module.formatRtkDate;
      paintParchmentPanel = module.paintParchmentPanel;
    }, function (module) {
      applyUiSprite = module.applyUiSprite;
      applyFantasyBox = module.applyFantasyBox;
      clearNodeGraphics = module.clearNodeGraphics;
    }, function (module) {
      resolveUiTextInset = module.resolveUiTextInset;
      UI_TEXT_INSET = module.UI_TEXT_INSET;
      infoBoxLabelLayout = module.infoBoxLabelLayout;
      UI_FONT_MIN = module.UI_FONT_MIN;
      UI_TEXT_INSET_MIN = module.UI_TEXT_INSET_MIN;
    }],
    execute: function () {
      exports({
        buildAdviceBar: buildAdviceBar,
        buildRtk14PlayerCard: buildRtk14PlayerCard,
        ensureLeftMenuSpine: ensureLeftMenuSpine,
        ensureRtkPanelButton: ensureRtkPanelButton,
        paintDomesticChrome: paintDomesticChrome,
        paintRtkRectButton: paintRtkRectButton,
        refreshPlayerCardLabels: refreshPlayerCardLabels,
        rtkInkColor: rtkInkColor,
        styleCircularProceedButton: styleCircularProceedButton,
        styleMenuSlatButton: styleMenuSlatButton
      });
      cclegacy._RF.push({}, "7b4a4x5hBFMpqy5CVKQCi+n", "Rtk14HudBuilder", undefined);

      /**
       * Left HUD geometry (canvas-local, 1280×720).
       * Keep portrait / proceed fully inside −640..640 for reliable hit-tests.
       */
      /**
       * HUD chrome ≈ 60% of prior size (WORLD_HEX_SIZE stays 72).
       * Keep in sync with STRATEGY_HUD safe zones — left column only.
       * Proceed sits clearly below the faction card (no z-overlap).
       */
      var RTK_HUD = exports('RTK_HUD', {
        cardX: -400,
        cardY: 300,
        portraitR: 28,
        portraitLocalX: -118,
        proceedR: 28,
        proceedX: -560,
        /** Card bottom ≈ 300−48=252 → proceed top ≈ 214+28=242 — clear gap. */
        proceedY: 214,
        /** Left command rail — all slots share menuX (no arc offset). */
        menuX: -560,
        menuTopY: 140,
        menuGap: 36,
        /** Keep in sync with STRATEGY_HUD.railW / railH. */
        menuW: 128,
        menuH: 36,
        adviceY: -322,
        adviceW: 620,
        adviceH: 44,
        infoBarW: 168,
        infoBarH: 30
      });
      /**
       * Build original RTK14-look HUD chrome (Graphics only — no KOEI assets).
       * Callers keep wiring EnterCity / foreign buttons / hit-tests.
       */
      function buildRtk14PlayerCard(parent) {
        var _portrait$getComponen, _info$getComponent, _badge$getComponent;
        var root = parent.getChildByName('RtkPlayerCard');
        if (!root) {
          root = new Node('RtkPlayerCard');
          parent.addChild(root);
        }
        root.layer = Layers.Enum.UI_2D;
        root.setPosition(RTK_HUD.cardX, RTK_HUD.cardY, 0);
        var ut = root.getComponent(UITransform);
        if (!ut) {
          ut = root.addComponent(UITransform);
        }
        // Prefer StrategyHud geometry; legacy builder kept for probes / fallbacks.
        ut.setContentSize(250, 96);

        // Portrait
        var portrait = root.getChildByName('Portrait');
        if (!portrait) {
          portrait = new Node('Portrait');
          root.addChild(portrait);
        }
        portrait.layer = Layers.Enum.UI_2D;
        portrait.setPosition(RTK_HUD.portraitLocalX, 0, 0);
        var put = portrait.getComponent(UITransform);
        if (!put) {
          put = portrait.addComponent(UITransform);
        }
        put.setContentSize(RTK_HUD.portraitR * 2 + 8, RTK_HUD.portraitR * 2 + 8);
        var pg = (_portrait$getComponen = portrait.getComponent(Graphics)) != null ? _portrait$getComponen : portrait.addComponent(Graphics);
        var portraitApplied = applyUiSprite(portrait, 'portrait_ring', RTK_HUD.portraitR * 2 + 8, RTK_HUD.portraitR * 2 + 8);
        if (!portraitApplied) {
          paintPortraitRing(pg, RTK_HUD.portraitR);
        }

        // B3 Fantasy UI Box plate (behind portrait / info).
        applyFantasyBox(root, 250, 96, 'normal', 'CardFantasyBox', 0);

        // Info bar
        var info = root.getChildByName('InfoBar');
        if (!info) {
          info = new Node('InfoBar');
          root.addChild(info);
        }
        info.layer = Layers.Enum.UI_2D;
        info.setPosition(70, 8, 0);
        var iut = info.getComponent(UITransform);
        if (!iut) {
          iut = info.addComponent(UITransform);
        }
        iut.setContentSize(RTK_HUD.infoBarW, RTK_HUD.infoBarH);
        var ig = (_info$getComponent = info.getComponent(Graphics)) != null ? _info$getComponent : info.addComponent(Graphics);
        var infoTex = applyFantasyBox(info, RTK_HUD.infoBarW, RTK_HUD.infoBarH, 'normal', 'TexBg', 0);
        if (!infoTex) {
          ig.clear();
          ig.fillColor = rtkColor(RTK14.boxFillDark, 230);
          ig.roundRect(-RTK_HUD.infoBarW / 2, -RTK_HUD.infoBarH / 2, RTK_HUD.infoBarW, RTK_HUD.infoBarH, RTK_HUD.infoBarH / 2);
          ig.fill();
          ig.strokeColor = rtkColor(RTK14.silver, 220);
          ig.lineWidth = 1.5;
          ig.roundRect(-RTK_HUD.infoBarW / 2, -RTK_HUD.infoBarH / 2, RTK_HUD.infoBarW, RTK_HUD.infoBarH, RTK_HUD.infoBarH / 2);
          ig.stroke();
        }
        var infoPad = resolveUiTextInset(RTK_HUD.infoBarW, RTK_HUD.infoBarH);
        var turnLabel = ensureLabel(info, 'TurnText', '190년 1월 상순', 8, 14);
        turnLabel.node.setPosition(-RTK_HUD.infoBarW / 2 + infoPad, 8, 0);
        turnLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        turnLabel.verticalAlign = Label.VerticalAlign.CENTER;
        turnLabel.overflow = Label.Overflow.CLAMP;
        // Ink on parchment face (was parchment-on-wood before textures).
        applyInkLabel(turnLabel, 13);
        var turnUt = turnLabel.node.getComponent(UITransform);
        if (turnUt) {
          turnUt.setContentSize(Math.max(1, RTK_HUD.infoBarW - infoPad * 2), 20);
          turnUt.setAnchorPoint(0, 0.5);
        }
        var lordLabel = ensureLabel(info, 'LordText', '군주', -8, 15);
        lordLabel.node.setPosition(-RTK_HUD.infoBarW / 2 + infoPad, -8, 0);
        lordLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        lordLabel.verticalAlign = Label.VerticalAlign.CENTER;
        lordLabel.overflow = Label.Overflow.CLAMP;
        applyGoldLabel(lordLabel, 14);
        var lordUt = lordLabel.node.getComponent(UITransform);
        if (lordUt) {
          lordUt.setContentSize(Math.max(1, RTK_HUD.infoBarW / 2 - infoPad), 22);
          lordUt.setAnchorPoint(0, 0.5);
        }
        var ordersLabel = ensureLabel(info, 'OrdersText', '명령서 6', -8, 13);
        ordersLabel.node.setPosition(infoPad, -8, 0);
        ordersLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        ordersLabel.verticalAlign = Label.VerticalAlign.CENTER;
        ordersLabel.overflow = Label.Overflow.CLAMP;
        applyInkLabel(ordersLabel, 12);
        var ordUt = ordersLabel.node.getComponent(UITransform);
        if (ordUt) {
          ordUt.setContentSize(Math.max(1, RTK_HUD.infoBarW / 2 - infoPad), 20);
          ordUt.setAnchorPoint(0, 0.5);
        }

        // Rank badge
        var badge = root.getChildByName('RankBadge');
        if (!badge) {
          badge = new Node('RankBadge');
          root.addChild(badge);
        }
        badge.layer = Layers.Enum.UI_2D;
        badge.setPosition(210, 4, 0);
        var but = badge.getComponent(UITransform);
        if (!but) {
          but = badge.addComponent(UITransform);
        }
        but.setContentSize(56, 56);
        var bg = (_badge$getComponent = badge.getComponent(Graphics)) != null ? _badge$getComponent : badge.addComponent(Graphics);
        bg.clear();
        bg.fillColor = rtkColor(RTK14.bronze, 255);
        bg.circle(0, 0, 26);
        bg.fill();
        bg.strokeColor = rtkColor(RTK14.silver, 255);
        bg.lineWidth = 2.5;
        bg.circle(0, 0, 26);
        bg.stroke();
        var rankLabel = ensureLabel(badge, 'RankText', '왕도\nLv.1', 0, 11);
        rankLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
        applyInkLabel(rankLabel, 10);
        var rUt = rankLabel.node.getComponent(UITransform);
        if (rUt) {
          rUt.setContentSize(50, 40);
        }
        return {
          root: root,
          turnLabel: turnLabel,
          lordLabel: lordLabel,
          ordersLabel: ordersLabel,
          rankLabel: rankLabel
        };
      }

      /** Large circular 진행 (end-turn) button — silver rim, B3 dark-red face. */
      function styleCircularProceedButton(btn, labelText) {
        var r = RTK_HUD.proceedR;
        var size = r * 2 + 8;
        var ut = btn.getComponent(UITransform);
        if (!ut) {
          ut = btn.addComponent(UITransform);
        }
        ut.setContentSize(size, size);
        ut.setAnchorPoint(0.5, 0.5);
        var g = btn.getComponent(Graphics);
        if (!g) {
          g = btn.addComponent(Graphics);
        }
        // Square B3 box behind a silver disc face (avoids cream proceed_disc).
        var texOk = applyFantasyBox(btn, size, size, 'hover', 'TexBg', 0);
        if (!texOk) {
          paintGoldDisc(g, r, RTK14.boxFill);
        } else {
          clearNodeGraphics(btn);
          // Inner silver ring hint on top of sliced box.
          g.fillColor = rtkColor(RTK14.silver, 0);
          g.clear();
        }
        var labelNode = btn.getChildByName('Label');
        if (!labelNode) {
          labelNode = new Node('Label');
          btn.addChild(labelNode);
        }
        labelNode.layer = Layers.Enum.UI_2D;
        var lut = labelNode.getComponent(UITransform);
        if (!lut) {
          lut = labelNode.addComponent(UITransform);
        }
        var labelBox = Math.max(16, size - 16);
        lut.setContentSize(labelBox, labelBox);
        lut.setAnchorPoint(0.5, 0.5);
        labelNode.setPosition(0, 0, 0);
        var label = labelNode.getComponent(Label);
        if (!label) {
          label = labelNode.addComponent(Label);
        }
        label.string = labelText;
        label.horizontalAlign = Label.HorizontalAlign.CENTER;
        label.verticalAlign = Label.VerticalAlign.CENTER;
        label.overflow = Label.Overflow.NONE;
        applyInkLabel(label, UI_FONT_MIN);
        forwardButtonLabelHits(labelNode);
        labelNode.setSiblingIndex(btn.children.length - 1);
      }

      /** Style a rectangular control as a parchment menu slat. */
      function styleMenuSlatButton(btn, labelText, width, height, selected) {
        if (selected === void 0) {
          selected = false;
        }
        var ut = btn.getComponent(UITransform);
        if (!ut) {
          ut = btn.addComponent(UITransform);
        }
        ut.setContentSize(width, height);
        var labelNode = btn.getChildByName('Label');
        if (!labelNode) {
          labelNode = new Node('Label');
          btn.addChild(labelNode);
        }
        labelNode.layer = Layers.Enum.UI_2D;
        var lut = labelNode.getComponent(UITransform);
        if (!lut) {
          lut = labelNode.addComponent(UITransform);
        }
        var inset = Math.max(UI_TEXT_INSET_MIN, Math.min(10, Math.floor(Math.min(width, height) / 4)));
        lut.setContentSize(Math.max(8, width - inset * 2), Math.max(8, height - inset * 2));
        lut.setAnchorPoint(0.5, 0.5);
        labelNode.setPosition(0, 0, 0);
        var label = labelNode.getComponent(Label);
        if (!label) {
          label = labelNode.addComponent(Label);
        }
        label.string = labelText;
        label.horizontalAlign = Label.HorizontalAlign.CENTER;
        label.verticalAlign = Label.VerticalAlign.CENTER;
        // Fixed ≥ UI_FONT_MIN — never height-based shrink / Overflow.SHRINK.
        label.overflow = Label.Overflow.NONE;
        applyInkLabel(label, UI_FONT_MIN);
        var g = btn.getComponent(Graphics);
        if (!g) {
          g = btn.addComponent(Graphics);
        }
        var texOk = applyFantasyBox(btn, width, height, selected ? 'select' : 'normal', 'TexBg', 0);
        if (!texOk) {
          paintMenuSlat(g, width, height, selected);
        } else {
          clearNodeGraphics(btn);
          if (selected) {
            g.fillColor = rtkColor(RTK14.silver, 255);
            var tipX = width / 2 - 8;
            g.moveTo(tipX, 0);
            g.lineTo(tipX + 10, 7);
            g.lineTo(tipX + 10, -7);
            g.close();
            g.fill();
          }
        }
        forwardButtonLabelHits(labelNode);
        labelNode.setSiblingIndex(btn.children.length - 1);
      }

      /**
       * Decorative edge strip LEFT of the command rail (visual only).
       * Kept clear of 진행 (proceedY) and rail slot faces — no sweeping arc.
       */
      function ensureLeftMenuSpine(parent) {
        var _spine$getComponent;
        var spine = parent.getChildByName('RtkMenuSpine');
        if (!spine) {
          spine = new Node('RtkMenuSpine');
          parent.addChild(spine);
        }
        spine.layer = Layers.Enum.UI_2D;
        // Canvas left gutter only (rail left ≈ −616); never reach proceed/rail X.
        var railLeft = RTK_HUD.menuX - RTK_HUD.menuW / 2;
        spine.setPosition(Math.min(-620, railLeft - 48), 20, 0);
        spine.setSiblingIndex(0);
        var ut = spine.getComponent(UITransform);
        if (!ut) {
          ut = spine.addComponent(UITransform);
        }
        ut.setContentSize(2, 2);
        var g = (_spine$getComponent = spine.getComponent(Graphics)) != null ? _spine$getComponent : spine.addComponent(Graphics);
        g.clear();
        // Vertical wood fillet — stays in the left gutter (x local 0..12).
        var topY = RTK_HUD.menuTopY - 20;
        // Include session actions under 로그 (slots 6–7: 저장 / 새로시작).
        var botY = RTK_HUD.menuTopY - RTK_HUD.menuGap * 7 - 20;
        g.strokeColor = rtkColor(RTK14.wood, 180);
        g.lineWidth = 6;
        g.moveTo(0, topY);
        g.lineTo(0, botY);
        g.stroke();
        g.strokeColor = rtkColor(RTK14.silver, 120);
        g.lineWidth = 1.5;
        g.moveTo(5, topY);
        g.lineTo(5, botY);
        g.stroke();
        return spine;
      }

      /** Bottom advice / dialogue bar. */
      function buildAdviceBar(parent, initialText) {
        var _root$getComponent;
        var root = parent.getChildByName('RtkAdviceBar');
        if (!root) {
          root = new Node('RtkAdviceBar');
          parent.addChild(root);
        }
        root.layer = Layers.Enum.UI_2D;
        root.setPosition(40, RTK_HUD.adviceY, 0);
        var ut = root.getComponent(UITransform);
        if (!ut) {
          ut = root.addComponent(UITransform);
        }
        ut.setContentSize(RTK_HUD.adviceW, RTK_HUD.adviceH);
        // Full size for drawing; MapScene hit-tests only buttons (DOM bridge).
        var g = (_root$getComponent = root.getComponent(Graphics)) != null ? _root$getComponent : root.addComponent(Graphics);
        var adviceTex = applyFantasyBox(root, RTK_HUD.adviceW, RTK_HUD.adviceH, 'normal', 'TexBg', 0);
        if (!adviceTex) {
          paintAdviceBar(g, RTK_HUD.adviceW, RTK_HUD.adviceH);
        } else {
          clearNodeGraphics(root);
        }
        var label = ensureLabel(root, 'AdviceText', initialText, 0, 15);
        label.node.setSiblingIndex(root.children.length - 1);
        applyInkLabel(label, 15);
        var advicePad = resolveUiTextInset(RTK_HUD.adviceW, RTK_HUD.adviceH, UI_TEXT_INSET);
        var layout = infoBoxLabelLayout(RTK_HUD.adviceW, RTK_HUD.adviceH, {
          padding: advicePad
        });
        label.horizontalAlign = Label.HorizontalAlign.LEFT;
        label.verticalAlign = Label.VerticalAlign.CENTER;
        label.overflow = Label.Overflow.CLAMP;
        var lut = label.node.getComponent(UITransform);
        if (lut) {
          lut.setContentSize(layout.w, layout.h);
          lut.setAnchorPoint(0, 0.5);
        }
        label.node.setPosition(layout.x, layout.y, 0);
        return {
          root: root,
          label: label
        };
      }
      function refreshPlayerCardLabels(card, info) {
        var _info$rankLabel;
        card.turnLabel.string = formatRtkDate(info.turn);
        card.lordLabel.string = info.lordName;
        // Orders shown as number beside icon in StrategyHud resource row.
        card.ordersLabel.string = "" + Math.max(0, info.orders);
        card.rankLabel.string = (_info$rankLabel = info.rankLabel) != null ? _info$rankLabel : '왕도\nLv.1';
      }

      /** Domestic / overlay panel background — B3 Fantasy UI Box. */
      function paintDomesticChrome(root, width, height) {
        var _root$getComponent2;
        if (width === void 0) {
          width = 720;
        }
        if (height === void 0) {
          height = 560;
        }
        var ut = root.getComponent(UITransform);
        if (!ut) {
          ut = root.addComponent(UITransform);
        }
        ut.setContentSize(width, height);
        var g = (_root$getComponent2 = root.getComponent(Graphics)) != null ? _root$getComponent2 : root.addComponent(Graphics);
        var panelOk = applyFantasyBox(root, width, height, 'normal', 'TexBg', 0);
        if (!panelOk) {
          paintParchmentPanel(g, width, height, {
            fillAlpha: 235,
            radius: 12,
            lineWidth: 3
          });
        } else {
          clearNodeGraphics(root);
        }
      }

      /** Soft B3 fill for legacy rect buttons that are not menu slats. */
      function paintRtkRectButton(node, width, height, fillHex) {
        if (fillHex === void 0) {
          fillHex = RTK14.boxFillDark;
        }
        paintPanelButton(node, width, height, rtkColor(fillHex, 235), rtkColor(RTK14.silver, 255), rtkColor(RTK14.ink, 255));
      }
      function ensureRtkPanelButton(parent, name, labelText, y, width, height, fillHex) {
        if (fillHex === void 0) {
          fillHex = RTK14.boxFillDark;
        }
        var btn = ensurePanelButton(parent, name, labelText, y, width, height, rtkColor(fillHex, 235));
        // Prefer sliced B3 box over flat cream rect.
        if (!applyFantasyBox(btn, width, height, 'normal', 'TexBg', 0)) {
          paintRtkRectButton(btn, width, height, fillHex);
        }
        return btn;
      }

      /** Hide unused Color import warning by exporting a helper used by MapScene. */
      function rtkInkColor() {
        return rtkColor(RTK14.ink, 255);
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/Rtk14UiTextures.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc'], function (exports) {
  var _asyncToGenerator, _regeneratorRuntime, _createForOfIteratorHelperLoose, cclegacy, resources, SpriteFrame, Graphics, UITransform, Sprite, Node, Layers;
  return {
    setters: [function (module) {
      _asyncToGenerator = module.asyncToGenerator;
      _regeneratorRuntime = module.regeneratorRuntime;
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
    }, function (module) {
      cclegacy = module.cclegacy;
      resources = module.resources;
      SpriteFrame = module.SpriteFrame;
      Graphics = module.Graphics;
      UITransform = module.UITransform;
      Sprite = module.Sprite;
      Node = module.Node;
      Layers = module.Layers;
    }],
    execute: function () {
      exports({
        applyFantasyBox: applyFantasyBox,
        applyUiSprite: applyUiSprite,
        clearNodeGraphics: clearNodeGraphics,
        countAppliedUiSprites: countAppliedUiSprites,
        fantasyBoxTextureKey: fantasyBoxTextureKey,
        getRtk14UiTexture: getRtk14UiTexture,
        preloadRtk14UiTextures: preloadRtk14UiTextures,
        rtk14UiTexturesReady: rtk14UiTexturesReady
      });
      cclegacy._RF.push({}, "c3e8fGim01OeowvHWpbDk+R", "Rtk14UiTextures", undefined);

      /**
       * Strategy HUD textures under resources/textures/ui
       * B3 Fantasy UI Box (CC0, StumpyStrust / OpenGameArt) + Twemoji icons.
       *
       * Creator paths: textures/ui/<name>/spriteFrame
       * Fantasy box: textures/ui/fantasy_box/box_normal (and hover/select)
       */
      var RTK14_UI_TEXTURE_KEYS = exports('RTK14_UI_TEXTURE_KEYS', ['parchment_panel', 'gold_frame', 'thick_frame', 'portrait_ring', 'menu_slat', 'proceed_disc', 'dark_panel', 'rail_slot', 'rail_slot_sel', 'minimap_frame', 'icon_gold', 'icon_food', 'icon_orders', 'icon_cmd_appoint', 'icon_cmd_march', 'icon_cmd_diplo', 'icon_cmd_recruit', 'icon_cmd_info', 'icon_cmd_log', 'icon_close', 'panel_header', 'icon_header_castle', 'icon_header_books', /** B3 Fantasy UI Box (CC0) — silver filigree + dark red fill */
      'fantasy_box_normal', 'fantasy_box_hover', 'fantasy_box_select']);
      var FANTASY_BOX_KEY = {
        normal: 'fantasy_box_normal',
        hover: 'fantasy_box_hover',
        select: 'fantasy_box_select'
      };

      /** Cocos resources path override for nested fantasy_box assets. */
      var TEXTURE_RESOURCE_PATH = {
        fantasy_box_normal: 'textures/ui/fantasy_box/box_normal',
        fantasy_box_hover: 'textures/ui/fantasy_box/box_hover',
        fantasy_box_select: 'textures/ui/fantasy_box/box_select'
      };

      /** 9-slice insets matching ornate silver corners on 128×128 source. */
      var FANTASY_BOX_SLICE_INSET = exports('FANTASY_BOX_SLICE_INSET', 28);
      var cache = {};
      var loadPromise = null;
      function getRtk14UiTexture(key) {
        var _cache$key;
        return (_cache$key = cache[key]) != null ? _cache$key : null;
      }
      function rtk14UiTexturesReady() {
        return RTK14_UI_TEXTURE_KEYS.every(function (k) {
          return !!cache[k];
        });
      }
      function resourceBasePath(key) {
        var _TEXTURE_RESOURCE_PAT;
        return (_TEXTURE_RESOURCE_PAT = TEXTURE_RESOURCE_PATH[key]) != null ? _TEXTURE_RESOURCE_PAT : "textures/ui/" + key;
      }
      function applySliceInsets(sf) {
        try {
          var inset = FANTASY_BOX_SLICE_INSET;
          var anySf = sf;
          if (typeof anySf.insetTop === 'number') {
            anySf.insetTop = inset;
            anySf.insetBottom = inset;
            anySf.insetLeft = inset;
            anySf.insetRight = inset;
          }
        } catch (_unused) {
          /* ignore — meta borders still apply after import */
        }
      }
      function loadOne(key) {
        return new Promise(function (resolve) {
          var base = resourceBasePath(key);
          var path = base + "/spriteFrame";
          resources.load(path, SpriteFrame, function (err, asset) {
            if (err || !asset) {
              resources.load(base, SpriteFrame, function (err2, asset2) {
                if (err2 || !asset2) {
                  console.warn("[Rtk14UiTextures] load failed " + path, err != null ? err : err2);
                  resolve(false);
                  return;
                }
                if (key.startsWith('fantasy_box_')) {
                  applySliceInsets(asset2);
                }
                cache[key] = asset2;
                resolve(true);
              });
              return;
            }
            if (key.startsWith('fantasy_box_')) {
              applySliceInsets(asset);
            }
            cache[key] = asset;
            resolve(true);
          });
        });
      }

      /** Preload all HUD SpriteFrames once. Safe to call multiple times. */
      function preloadRtk14UiTextures() {
        if (!loadPromise) {
          loadPromise = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee2() {
            var status;
            return _regeneratorRuntime().wrap(function _callee2$(_context2) {
              while (1) switch (_context2.prev = _context2.next) {
                case 0:
                  status = {};
                  _context2.next = 3;
                  return Promise.all(RTK14_UI_TEXTURE_KEYS.map( /*#__PURE__*/_asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee(key) {
                    return _regeneratorRuntime().wrap(function _callee$(_context) {
                      while (1) switch (_context.prev = _context.next) {
                        case 0:
                          _context.next = 2;
                          return loadOne(key);
                        case 2:
                          status[key] = _context.sent;
                        case 3:
                        case "end":
                          return _context.stop();
                      }
                    }, _callee);
                  }))));
                case 3:
                  return _context2.abrupt("return", status);
                case 4:
                case "end":
                  return _context2.stop();
              }
            }, _callee2);
          }))();
        }
        return loadPromise;
      }
      function ensureBgChild(parent, name) {
        var bg = parent.getChildByName(name);
        if (!bg) {
          bg = new Node(name);
          parent.addChild(bg);
        }
        bg.layer = Layers.Enum.UI_2D;
        return bg;
      }

      /** Clear vector face so blue/default Graphics does not cover the sprite. */
      function clearNodeGraphics(node) {
        var g = node.getComponent(Graphics);
        if (g) {
          g.clear();
        }
      }
      function setSpriteCustomSize(sprite, ut, width, height) {
        try {
          var sm = Sprite.SizeMode;
          if (sm && typeof sm.CUSTOM === 'number') {
            sprite.sizeMode = sm.CUSTOM;
          } else {
            sprite.sizeMode = 0;
          }
        } catch (_unused2) {
          try {
            sprite.sizeMode = 0;
          } catch (_unused3) {
            /* ignore */
          }
        }
        ut.setContentSize(width, height);
      }
      function setSpriteSliced(sprite) {
        try {
          var st = Sprite.Type;
          if (st && typeof st.SLICED === 'number') {
            sprite.type = st.SLICED;
            return;
          }
        } catch (_unused4) {
          /* fall through */
        }
        // Cocos Creator 3.x: SIMPLE=0, SLICED=1
        try {
          sprite.type = 1;
        } catch (_unused5) {
          /* ignore */
        }
      }

      /**
       * Put a sized Sprite behind labels on `parent` (child TexBg / frame).
       * `z` = sibling index (0 = back). Returns true when the texture was applied.
       */
      function applyUiSprite(parent, key, width, height, childName, z, opts) {
        if (childName === void 0) {
          childName = 'TexBg';
        }
        if (z === void 0) {
          z = 0;
        }
        var sf = getRtk14UiTexture(key);
        if (!sf) {
          return false;
        }
        var bg = ensureBgChild(parent, childName);
        var ut = bg.getComponent(UITransform);
        if (!ut) {
          ut = bg.addComponent(UITransform);
        }
        ut.setContentSize(width, height);
        ut.setAnchorPoint(0.5, 0.5);
        bg.setPosition(0, 0, 0);
        bg.setSiblingIndex(Math.max(0, Math.min(z, parent.children.length - 1)));
        var sprite = bg.getComponent(Sprite);
        if (!sprite) {
          sprite = bg.addComponent(Sprite);
        }
        sprite.spriteFrame = sf;
        if (opts != null && opts.sliced || key.startsWith('fantasy_box_')) {
          setSpriteSliced(sprite);
        }
        setSpriteCustomSize(sprite, ut, width, height);
        clearNodeGraphics(parent);
        return true;
      }

      /**
       * Apply B3 Fantasy UI Box as a single chrome plate (border + fill).
       * Prefer this over parchment + gold_frame pairs.
       */
      function applyFantasyBox(parent, width, height, variant, childName, z) {
        if (variant === void 0) {
          variant = 'normal';
        }
        if (childName === void 0) {
          childName = 'FantasyBox';
        }
        if (z === void 0) {
          z = 0;
        }
        return applyUiSprite(parent, FANTASY_BOX_KEY[variant], width, height, childName, z, {
          sliced: true
        });
      }
      function fantasyBoxTextureKey(variant) {
        if (variant === void 0) {
          variant = 'normal';
        }
        return FANTASY_BOX_KEY[variant];
      }

      /** Probe helper for runtime verify — counts SpriteFrames under a node. */
      function countAppliedUiSprites(root) {
        var n = 0;
        var walk = function walk(node) {
          var sp = node.getComponent(Sprite);
          if (sp != null && sp.spriteFrame) {
            n += 1;
          }
          for (var _iterator = _createForOfIteratorHelperLoose(node.children), _step; !(_step = _iterator()).done;) {
            var c = _step.value;
            walk(c);
          }
        };
        walk(root);
        return n;
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/Rtk14UiTheme.ts", ['cc', './SceneUiUtil.ts', './InfoBoxText.ts'], function (exports) {
  var cclegacy, Node, Layers, UITransform, Label, colorFromHex, UI_FONT_MIN;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
      Node = module.Node;
      Layers = module.Layers;
      UITransform = module.UITransform;
      Label = module.Label;
    }, function (module) {
      colorFromHex = module.colorFromHex;
    }, function (module) {
      UI_FONT_MIN = module.UI_FONT_MIN;
    }],
    execute: function () {
      exports({
        applyGoldLabel: applyGoldLabel,
        applyInkLabel: applyInkLabel,
        applyParchmentLabel: applyParchmentLabel,
        ensureWatermarkTitle: ensureWatermarkTitle,
        formatRtkDate: formatRtkDate,
        paintAdviceBar: paintAdviceBar,
        paintGoldDisc: paintGoldDisc,
        paintMenuSlat: paintMenuSlat,
        paintParchmentPanel: paintParchmentPanel,
        paintPortraitRing: paintPortraitRing,
        rtkColor: rtkColor
      });
      cclegacy._RF.push({}, "7a8199ZJIhBS5NwvqLPjZDh", "Rtk14UiTheme", undefined);

      /**
       * B3 Fantasy UI Box visual tokens (silver filigree + dark reddish fill).
       * Source: OpenGameArt Fantasy UI Box (CC0, StumpyStrust) — not KOEI assets.
       */
      var RTK14 = exports('RTK14', {
        /** Bright silver highlight on filigree */
        silver: '#d8d8d8',
        silverLight: '#f0f0f0',
        silverDark: '#6e6e6e',
        /** Alias kept for existing call sites — maps to silver accents */
        gold: '#c9c9c9',
        goldLight: '#e8e8e8',
        goldDark: '#5a5a5a',
        wood: '#3a1810',
        woodDark: '#1a0c08',
        /** Dark mahogany / burnt sienna fill (box center ≈ rgb 171,66,35) */
        boxFill: '#ab4223',
        boxFillDark: '#5a2818',
        parchment: '#ab4223',
        parchmentDark: '#6e3018',
        /** Light text on dark red panels */
        ink: '#f2e6d4',
        bronze: '#8a4a28',
        panelFill: '#2a140e',
        adviceFill: '#2a140e',
        darkPanel: '#2a140e',
        seaMini: '#204858',
        landMini: '#6e5c3a',
        ownMini: '#2ec86e',
        ownGlow: '#2ecc71',
        enemyGlow: '#e74c3c',
        neutralGlow: '#d4af37',
        namePlateBg: '#3a1810'
      });
      function rtkColor(hex, alpha) {
        if (alpha === void 0) {
          alpha = 255;
        }
        return colorFromHex(hex, alpha);
      }

      /** Semi-transparent dark red panel with silver trim (Graphics fallback for B3). */
      function paintParchmentPanel(g, width, height, opts) {
        var _opts$fillAlpha, _opts$radius, _opts$lineWidth;
        var fillA = (_opts$fillAlpha = opts == null ? void 0 : opts.fillAlpha) != null ? _opts$fillAlpha : 235;
        var radius = (_opts$radius = opts == null ? void 0 : opts.radius) != null ? _opts$radius : 10;
        var lineWidth = (_opts$lineWidth = opts == null ? void 0 : opts.lineWidth) != null ? _opts$lineWidth : 3;
        var hw = width / 2;
        var hh = height / 2;
        g.clear();
        g.fillColor = rtkColor(RTK14.boxFillDark, fillA);
        g.roundRect(-hw, -hh, width, height, radius);
        g.fill();
        g.fillColor = rtkColor(RTK14.boxFill, Math.min(200, fillA));
        g.roundRect(-hw + 5, -hh + 5, width - 10, height - 10, Math.max(4, radius - 2));
        g.fill();
        g.strokeColor = rtkColor(RTK14.silver, 255);
        g.lineWidth = lineWidth;
        g.roundRect(-hw, -hh, width, height, radius);
        g.stroke();
        g.strokeColor = rtkColor(RTK14.silverLight, 140);
        g.lineWidth = 1;
        g.roundRect(-hw + 3, -hh + 3, width - 6, height - 6, Math.max(3, radius - 2));
        g.stroke();
      }

      /** Dark translucent advice / log bar with silver rim. */
      function paintAdviceBar(g, width, height) {
        var hw = width / 2;
        var hh = height / 2;
        g.clear();
        g.fillColor = rtkColor(RTK14.boxFillDark, 220);
        g.roundRect(-hw, -hh, width, height, Math.min(10, height / 2));
        g.fill();
        g.strokeColor = rtkColor(RTK14.silver, 200);
        g.lineWidth = 1.5;
        g.roundRect(-hw, -hh, width, height, Math.min(10, height / 2));
        g.stroke();
      }

      /** Circular silver-rimmed proceed / back disc with dark red face. */
      function paintGoldDisc(g, radius, fillHex) {
        if (fillHex === void 0) {
          fillHex = RTK14.boxFill;
        }
        g.clear();
        g.fillColor = rtkColor(RTK14.silverDark, 255);
        g.circle(0, 0, radius);
        g.fill();
        g.fillColor = rtkColor(RTK14.silver, 255);
        g.circle(0, 0, radius - 3);
        g.fill();
        g.fillColor = rtkColor(RTK14.silverLight, 255);
        g.circle(0, 0, radius - 7);
        g.fill();
        g.fillColor = rtkColor(fillHex, 255);
        g.circle(0, 0, radius - 12);
        g.fill();
        g.strokeColor = rtkColor(RTK14.woodDark, 180);
        g.lineWidth = 1.5;
        g.circle(0, 0, radius - 12);
        g.stroke();
      }

      /** Rectangular B3 menu slat (silver rim + dark red fill). */
      function paintMenuSlat(g, width, height, selected) {
        if (selected === void 0) {
          selected = false;
        }
        var hw = width / 2;
        var hh = height / 2;
        g.clear();
        g.fillColor = rtkColor(selected ? RTK14.boxFill : RTK14.boxFillDark, selected ? 245 : 230);
        g.roundRect(-hw, -hh, width, height, 6);
        g.fill();
        g.strokeColor = rtkColor(selected ? RTK14.silverLight : RTK14.silver, 255);
        g.lineWidth = selected ? 2.5 : 2;
        g.roundRect(-hw, -hh, width, height, 6);
        g.stroke();
        if (selected) {
          g.fillColor = rtkColor(RTK14.silver, 255);
          var tipX = hw - 8;
          g.moveTo(tipX, 0);
          g.lineTo(tipX + 10, 7);
          g.lineTo(tipX + 10, -7);
          g.close();
          g.fill();
        }
      }

      /** Portrait placeholder: dark disc + silver ring. */
      function paintPortraitRing(g, radius) {
        g.clear();
        g.fillColor = rtkColor(RTK14.silverDark, 255);
        g.circle(0, 0, radius);
        g.fill();
        g.fillColor = rtkColor(RTK14.silver, 255);
        g.circle(0, 0, radius - 4);
        g.fill();
        g.fillColor = rtkColor(RTK14.silverLight, 255);
        g.circle(0, 0, radius - 9);
        g.fill();
        g.fillColor = rtkColor(RTK14.boxFillDark, 255);
        g.circle(0, 0, radius - 14);
        g.fill();
        g.fillColor = rtkColor(RTK14.ink, 220);
        g.circle(0, 8, radius * 0.26);
        g.fill();
        g.circle(0, -radius * 0.12, radius * 0.34);
        g.fill();
      }

      /** Large semi-transparent watermark title (e.g. 외교 / 내정). */
      function ensureWatermarkTitle(parent, name, text, fontSize) {
        if (fontSize === void 0) {
          fontSize = 96;
        }
        var node = parent.getChildByName(name);
        if (!node) {
          node = new Node(name);
          parent.addChild(node);
        }
        node.layer = Layers.Enum.UI_2D;
        node.setPosition(180, -40, 0);
        var ut = node.getComponent(UITransform);
        if (!ut) {
          ut = node.addComponent(UITransform);
        }
        ut.setContentSize(480, fontSize + 40);
        var label = node.getComponent(Label);
        if (!label) {
          label = node.addComponent(Label);
        }
        label.string = text;
        label.fontSize = fontSize;
        label.color = rtkColor(RTK14.silver, 55);
        label.horizontalAlign = Label.HorizontalAlign.RIGHT;
        label.verticalAlign = Label.VerticalAlign.CENTER;
        return label;
      }

      /** Format turn number into a Three Kingdoms-style date string. */
      function formatRtkDate(turn) {
        var t = Math.max(1, Math.floor(turn));
        var year = 190 + Math.floor((t - 1) / 36);
        var month = (t - 1) % 12 + 1;
        var period = ['상순', '중순', '하순'][(t - 1) % 3];
        return year + "\uB144 " + month + "\uC6D4 " + period;
      }

      /** Enforce UI_FONT_MIN — never shrink body/chrome text below the floor. */
      function clampLabelFont(label, size) {
        var floor = UI_FONT_MIN;
        if (typeof size === 'number') {
          label.fontSize = Math.max(floor, Math.floor(size));
        } else if (label.fontSize < floor) {
          label.fontSize = floor;
        }
      }
      function applyInkLabel(label, size) {
        label.color = rtkColor(RTK14.ink, 255);
        clampLabelFont(label, size);
      }
      function applyGoldLabel(label, size) {
        label.color = rtkColor(RTK14.silverLight, 255);
        clampLabelFont(label, size);
      }
      function applyParchmentLabel(label, size) {
        label.color = rtkColor(RTK14.ink, 230);
        clampLabelFont(label, size);
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/SaveManager.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './GameState.ts', './JsonRepository.ts', './LocalStorageSaveStorage.ts', './SaveSchema.ts'], function (exports) {
  var _extends, _createForOfIteratorHelperLoose, _asyncToGenerator, _regeneratorRuntime, cclegacy, GameState, loadJson, createPersistentSaveStorage, isSaveData;
  return {
    setters: [function (module) {
      _extends = module.extends;
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
      _asyncToGenerator = module.asyncToGenerator;
      _regeneratorRuntime = module.regeneratorRuntime;
    }, function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      GameState = module.GameState;
    }, function (module) {
      loadJson = module.loadJson;
    }, function (module) {
      createPersistentSaveStorage = module.createPersistentSaveStorage;
    }, function (module) {
      isSaveData = module.isSaveData;
    }],
    execute: function () {
      cclegacy._RF.push({}, "12d2c+WxLdE4a4QZxi6Vh9w", "SaveManager", undefined);
      /** In-memory storage for tests / editor preview. */
      var MemorySaveStorage = exports('MemorySaveStorage', /*#__PURE__*/function () {
        function MemorySaveStorage() {
          this.store = new Map();
        }
        var _proto = MemorySaveStorage.prototype;
        _proto.write = function write(slot, raw) {
          this.store.set(slot, raw);
        };
        _proto.read = function read(slot) {
          var _this$store$get;
          return (_this$store$get = this.store.get(slot)) != null ? _this$store$get : null;
        };
        _proto.remove = function remove(slot) {
          this.store["delete"](slot);
        };
        return MemorySaveStorage;
      }());
      /**
       * Serialize runtime GameState to JSON slots.
       * Catalogs are reattached on load from the provided maps (not embedded in save).
       */
      var SaveManager = exports('SaveManager', /*#__PURE__*/function () {
        function SaveManager(storage) {
          if (storage === void 0) {
            storage = new MemorySaveStorage();
          }
          this.config = null;
          this.storage = storage;
        }

        /** Build SaveManager with localStorage when available. */
        SaveManager.createPersistent = /*#__PURE__*/
        function () {
          var _createPersistent = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee() {
            var _config$keyPrefix;
            var config, storage, manager;
            return _regeneratorRuntime().wrap(function _callee$(_context) {
              while (1) switch (_context.prev = _context.next) {
                case 0:
                  _context.next = 2;
                  return loadJson('save_config.json');
                case 2:
                  config = _context.sent;
                  storage = createPersistentSaveStorage((_config$keyPrefix = config.keyPrefix) != null ? _config$keyPrefix : 'sam2ex.save.');
                  manager = new SaveManager(storage);
                  manager.setConfig(config);
                  return _context.abrupt("return", manager);
                case 7:
                case "end":
                  return _context.stop();
              }
            }, _callee);
          }));
          function createPersistent() {
            return _createPersistent.apply(this, arguments);
          }
          return createPersistent;
        }();
        var _proto2 = SaveManager.prototype;
        _proto2.ensureConfig = /*#__PURE__*/function () {
          var _ensureConfig = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee2() {
            return _regeneratorRuntime().wrap(function _callee2$(_context2) {
              while (1) switch (_context2.prev = _context2.next) {
                case 0:
                  if (this.config) {
                    _context2.next = 4;
                    break;
                  }
                  _context2.next = 3;
                  return loadJson('save_config.json');
                case 3:
                  this.config = _context2.sent;
                case 4:
                  return _context2.abrupt("return", this.config);
                case 5:
                case "end":
                  return _context2.stop();
              }
            }, _callee2, this);
          }));
          function ensureConfig() {
            return _ensureConfig.apply(this, arguments);
          }
          return ensureConfig;
        }();
        _proto2.getStorage = function getStorage() {
          return this.storage;
        };
        _proto2.setConfig = function setConfig(config) {
          this.config = config;
        };
        _proto2.serialize = function serialize(state) {
          return {
            turn: state.turn,
            world: state.world,
            scenarioId: state.scenarioId,
            rngSeed: state.rngSeed,
            factions: Array.from(state.factions.values()).map(function (f) {
              return _extends({}, f, {
                cities: f.cities.slice()
              });
            }),
            cities: Array.from(state.cities.values()).map(function (c) {
              return _extends({}, c, {
                garrison: c.garrison.slice()
              });
            }),
            generals: Array.from(state.generals.values()).map(function (g) {
              return _extends({}, g);
            })
          };
        };
        _proto2.deserialize = function deserialize(data, generalCatalog, cityCatalog) {
          var state = new GameState();
          state.turn = data.turn;
          state.world = data.world;
          state.scenarioId = data.scenarioId;
          state.rngSeed = data.rngSeed;
          state.generalCatalog = generalCatalog;
          state.cityCatalog = cityCatalog;
          state.factions = new Map(data.factions.map(function (f) {
            var _f$prestige, _f$advisorCode;
            return [f.id, _extends({}, f, {
              cities: [].concat(f.cities),
              prestige: (_f$prestige = f.prestige) != null ? _f$prestige : 50,
              advisorCode: (_f$advisorCode = f.advisorCode) != null ? _f$advisorCode : null
            })];
          }));
          state.cities = new Map(data.cities.map(function (c) {
            var _city$flood, _city$training, _city$disaster, _city$governorCode, _city$actionsMax, _city$actionsLeft;
            var city = _extends({}, c, {
              garrison: [].concat(c.garrison)
            });
            if (city.gold === undefined) {
              city.gold = 0;
            }
            city.flood = (_city$flood = city.flood) != null ? _city$flood : 200;
            city.training = (_city$training = city.training) != null ? _city$training : 50;
            city.disaster = (_city$disaster = city.disaster) != null ? _city$disaster : null;
            city.governorCode = (_city$governorCode = city.governorCode) != null ? _city$governorCode : null;
            city.actionsMax = (_city$actionsMax = city.actionsMax) != null ? _city$actionsMax : 10;
            city.actionsLeft = (_city$actionsLeft = city.actionsLeft) != null ? _city$actionsLeft : city.actionsMax;
            return [c.code, city];
          }));
          // If cities have no gold but faction has treasury, distribute once.
          var _loop = function _loop() {
            var faction = _step.value;
            var owned = faction.cities.map(function (code) {
              return state.cities.get(code);
            }).filter(function (c) {
              return !!c && c.factionId === faction.id;
            });
            var cityGoldSum = owned.reduce(function (s, c) {
              var _c$gold;
              return s + ((_c$gold = c.gold) != null ? _c$gold : 0);
            }, 0);
            if (cityGoldSum === 0 && faction.gold > 0 && owned.length > 0) {
              var each = Math.floor(faction.gold / owned.length);
              var rem = faction.gold - each * owned.length;
              owned.forEach(function (c, i) {
                c.gold = each + (i === 0 ? rem : 0);
              });
            }
          };
          for (var _iterator = _createForOfIteratorHelperLoose(state.factions.values()), _step; !(_step = _iterator()).done;) {
            _loop();
          }
          state.generals = new Map(data.generals.map(function (g) {
            var _general$capturedByFa, _general$prisonCityCo, _general$hidden;
            var general = _extends({}, g);
            if (general.factionId === null && general.status === '대기') {
              general.status = '재야';
            }
            general.capturedByFactionId = (_general$capturedByFa = general.capturedByFactionId) != null ? _general$capturedByFa : null;
            general.prisonCityCode = (_general$prisonCityCo = general.prisonCityCode) != null ? _general$prisonCityCo : null;
            general.hidden = (_general$hidden = general.hidden) != null ? _general$hidden : false;
            return [g.code, general];
          }));
          return state;
        }

        /** True when an autosave (or backup) payload exists in storage. */;
        _proto2.hasAutosave = function hasAutosave() {
          var config = this.config;
          if (!config) {
            return false;
          }
          var primary = this.storage.read(config.autosaveSlot);
          var backup = this.storage.read(config.backupSlot);
          return !!(primary && primary.length > 0) || !!(backup && backup.length > 0);
        }

        /** Drop autosave + backup (새 캠페인 시작 시). */;
        _proto2.clearAutosave = function clearAutosave() {
          var _this$storage$remove, _this$storage, _this$storage$remove2, _this$storage2;
          var config = this.config;
          if (!config) {
            return;
          }
          (_this$storage$remove = (_this$storage = this.storage).remove) == null || _this$storage$remove.call(_this$storage, config.autosaveSlot);
          (_this$storage$remove2 = (_this$storage2 = this.storage).remove) == null || _this$storage$remove2.call(_this$storage2, config.backupSlot);
          // MemorySaveStorage / localStorage wrappers that lack remove: overwrite empty
          if (!this.storage.remove) {
            this.storage.write(config.autosaveSlot, '');
            this.storage.write(config.backupSlot, '');
          }
        };
        _proto2.save = function save(state, scenarioId) {
          var config = this.requireConfig();
          var payload = {
            version: config.version,
            scenarioId: scenarioId,
            savedAt: new Date().toISOString(),
            state: this.serialize(state)
          };
          var raw = JSON.stringify(payload);

          // Rotate: current autosave → backup, then write new autosave
          var current = this.storage.read(config.autosaveSlot);
          if (current) {
            this.storage.write(config.backupSlot, current);
          }
          this.storage.write(config.autosaveSlot, raw);
        };
        _proto2.load = function load(generalCatalog, cityCatalog) {
          var _ref, _primary$error;
          var config = this.requireConfig();
          var primary = this.tryLoadSlot(config.autosaveSlot, config, generalCatalog, cityCatalog);
          if (primary.state) {
            return _extends({}, primary, {
              usedBackup: false
            });
          }
          var backup = this.tryLoadSlot(config.backupSlot, config, generalCatalog, cityCatalog);
          if (backup.state) {
            return _extends({}, backup, {
              usedBackup: true
            });
          }
          return {
            state: null,
            error: (_ref = (_primary$error = primary.error) != null ? _primary$error : backup.error) != null ? _ref : 'no save',
            usedBackup: false
          };
        };
        _proto2.tryLoadSlot = function tryLoadSlot(slot, config, generalCatalog, cityCatalog) {
          var raw = this.storage.read(slot);
          if (!raw) {
            return {
              state: null,
              error: null
            };
          }
          try {
            var parsed = JSON.parse(raw);
            if (!isSaveData(parsed)) {
              return {
                state: null,
                error: "corrupted save: " + slot
              };
            }
            if (parsed.version !== config.version) {
              return {
                state: null,
                error: config.unsupportedVersionMessage
              };
            }
            return {
              state: this.deserialize(parsed.state, generalCatalog, cityCatalog),
              error: null
            };
          } catch (_unused) {
            return {
              state: null,
              error: "corrupted save: " + slot
            };
          }
        };
        _proto2.requireConfig = function requireConfig() {
          if (!this.config) {
            throw new Error('SaveConfig not loaded');
          }
          return this.config;
        };
        return SaveManager;
      }());
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/SaveSchema.ts", ['cc'], function (exports) {
  var cclegacy;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
    }],
    execute: function () {
      exports('isSaveData', isSaveData);
      cclegacy._RF.push({}, "2a616nTzyBJMpfUEJJ6xe4N", "SaveSchema", undefined);
      function isSaveData(value) {
        if (!value || typeof value !== 'object') {
          return false;
        }
        var v = value;
        if (typeof v.version !== 'number' || typeof v.scenarioId !== 'string') {
          return false;
        }
        if (!v.state || typeof v.state !== 'object') {
          return false;
        }
        var s = v.state;
        return typeof s.turn === 'number' && typeof s.world === 'number' && typeof s.rngSeed === 'number' && Array.isArray(s.factions) && Array.isArray(s.cities) && Array.isArray(s.generals);
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/ScenarioLoader.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './GameState.ts', './BalanceConfig.ts', './JsonRepository.ts', './DomesticBudget.ts'], function (exports) {
  var _createForOfIteratorHelperLoose, _extends, _asyncToGenerator, _regeneratorRuntime, cclegacy, GameState, asGeneralStatus, loadBalance, loadJson, domesticActionsMax;
  return {
    setters: [function (module) {
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
      _extends = module.extends;
      _asyncToGenerator = module.asyncToGenerator;
      _regeneratorRuntime = module.regeneratorRuntime;
    }, function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      GameState = module.GameState;
      asGeneralStatus = module.asGeneralStatus;
    }, function (module) {
      loadBalance = module.loadBalance;
    }, function (module) {
      loadJson = module.loadJson;
    }, function (module) {
      domesticActionsMax = module.domesticActionsMax;
    }],
    execute: function () {
      cclegacy._RF.push({}, "99379Hs/ppIc6HJGWisXxB6", "ScenarioLoader", undefined);
      /**
       * Builds GameState from a scenario JSON file + loaded catalogs.
       * Unassigned world generals go to the free recruit pool (재야).
       */
      var ScenarioLoader = exports('ScenarioLoader', /*#__PURE__*/function () {
        function ScenarioLoader() {}
        var _proto = ScenarioLoader.prototype;
        _proto.load = /*#__PURE__*/function () {
          var _load = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee(scenarioRelativePath, data, rngSeed) {
            var errors, warnings, scenario, balance;
            return _regeneratorRuntime().wrap(function _callee$(_context) {
              while (1) switch (_context.prev = _context.next) {
                case 0:
                  if (rngSeed === void 0) {
                    rngSeed = 1;
                  }
                  errors = [];
                  warnings = [];
                  _context.prev = 3;
                  _context.next = 6;
                  return loadJson(scenarioRelativePath);
                case 6:
                  scenario = _context.sent;
                  _context.next = 9;
                  return loadBalance();
                case 9:
                  balance = _context.sent;
                  _context.next = 15;
                  break;
                case 12:
                  _context.prev = 12;
                  _context.t0 = _context["catch"](3);
                  return _context.abrupt("return", {
                    state: null,
                    errors: ["scenario/config load failed: " + String(_context.t0)],
                    warnings: warnings
                  });
                case 15:
                  return _context.abrupt("return", this.build(scenario, data, balance, rngSeed, errors, warnings));
                case 16:
                case "end":
                  return _context.stop();
              }
            }, _callee, this, [[3, 12]]);
          }));
          function load(_x, _x2, _x3) {
            return _load.apply(this, arguments);
          }
          return load;
        }();
        _proto.build = function build(scenario, data, balance, rngSeed, errors, warnings) {
          var _gs$initialPrestige, _balance$domestic$ini, _balance$domestic$ini2, _gs$freePoolStatus;
          if (errors === void 0) {
            errors = [];
          }
          if (warnings === void 0) {
            warnings = [];
          }
          var gs = balance.gameState;
          var world = scenario.world;
          var _data$getByWorld = data.getByWorld(world),
            worldGenerals = _data$getByWorld.generals,
            worldCities = _data$getByWorld.cities;
          var generalCatalog = new Map();
          for (var _iterator = _createForOfIteratorHelperLoose(worldGenerals), _step; !(_step = _iterator()).done;) {
            var g = _step.value;
            generalCatalog.set(g.code, g);
          }
          var cityCatalog = new Map();
          for (var _iterator2 = _createForOfIteratorHelperLoose(worldCities), _step2; !(_step2 = _iterator2()).done;) {
            var c = _step2.value;
            cityCatalog.set(c.code, c);
          }
          var placedGenerals = new Map();
          var state = new GameState();
          state.turn = 1;
          state.world = world;
          state.scenarioId = scenario.scenario_id;
          state.rngSeed = rngSeed;
          state.generalCatalog = generalCatalog;
          state.cityCatalog = cityCatalog;
          var initialPrestige = (_gs$initialPrestige = gs.initialPrestige) != null ? _gs$initialPrestige : 50;
          for (var _iterator3 = _createForOfIteratorHelperLoose((_scenario$factions = scenario.factions) != null ? _scenario$factions : []), _step3; !(_step3 = _iterator3()).done;) {
            var _scenario$factions;
            var faction = _step3.value;
            var ownedCities = [];
            for (var _iterator11 = _createForOfIteratorHelperLoose((_faction$cities = faction.cities) != null ? _faction$cities : []), _step11; !(_step11 = _iterator11()).done;) {
              var _faction$cities;
              var cityCode = _step11.value;
              if (!cityCatalog.has(cityCode)) {
                warnings.push("faction " + faction.id + ": unknown city " + cityCode);
                continue;
              }
              ownedCities.push(cityCode);
            }
            state.factions.set(faction.id, {
              id: faction.id,
              name: faction.name,
              leaderCode: faction.leader_code,
              cities: ownedCities,
              gold: 0,
              food: 0,
              troopsTotal: 0,
              prestige: initialPrestige,
              advisorCode: null
            });
          }
          var initialFlood = (_balance$domestic$ini = balance.domestic.initialFlood) != null ? _balance$domestic$ini : 200;
          var initialTraining = (_balance$domestic$ini2 = balance.domestic.initialTraining) != null ? _balance$domestic$ini2 : 50;
          for (var _iterator4 = _createForOfIteratorHelperLoose(worldCities), _step4; !(_step4 = _iterator4()).done;) {
            var _balance$domestic$bas, _balance$domestic$bas2;
            var city = _step4.value;
            state.cities.set(city.code, {
              code: city.code,
              factionId: null,
              population: city.population,
              morale: gs.initialMorale,
              defense: city.defense,
              commerce: city.commerce,
              garrison: [],
              troops: 0,
              food: Math.floor(city.population * gs.initialFoodPerPopulation),
              gold: 0,
              flood: initialFlood,
              training: initialTraining,
              disaster: null,
              governorCode: null,
              actionsMax: (_balance$domestic$bas = balance.domestic.baseActionsPerTurn) != null ? _balance$domestic$bas : 10,
              actionsLeft: (_balance$domestic$bas2 = balance.domestic.baseActionsPerTurn) != null ? _balance$domestic$bas2 : 10
            });
          }
          for (var _iterator5 = _createForOfIteratorHelperLoose((_scenario$city_assign = scenario.city_assignments) != null ? _scenario$city_assign : []), _step5; !(_step5 = _iterator5()).done;) {
            var _scenario$city_assign;
            var assignment = _step5.value;
            var _city = state.cities.get(assignment.city_code);
            if (!_city) {
              warnings.push("assignment: unknown city " + assignment.city_code);
              continue;
            }
            if (!state.factions.has(assignment.faction)) {
              warnings.push("assignment " + assignment.city_code + ": unknown faction " + assignment.faction);
              continue;
            }
            _city.factionId = assignment.faction;
            _city.troops = gs.initialTroopsPerCity;
            _city.gold = gs.initialGoldPerCity;
            _city.garrison = [];
            for (var _iterator12 = _createForOfIteratorHelperLoose((_assignment$generals = assignment.generals) != null ? _assignment$generals : []), _step12; !(_step12 = _iterator12()).done;) {
              var _assignment$generals;
              var code = _step12.value;
              if (!generalCatalog.has(code)) {
                warnings.push("assignment " + assignment.city_code + ": unknown general " + code);
                continue;
              }
              if (placedGenerals.has(code)) {
                errors.push("duplicate general " + code + " in " + placedGenerals.get(code) + " and " + assignment.city_code);
                continue;
              }
              placedGenerals.set(code, assignment.city_code);
              _city.garrison.push(code);
              state.generals.set(code, {
                code: code,
                factionId: assignment.faction,
                cityCode: assignment.city_code,
                loyalty: gs.initialLoyalty,
                hp: generalCatalog.get(code).stats.stamina,
                status: asGeneralStatus(gs.defaultGeneralStatus, gs),
                capturedByFactionId: null,
                prisonCityCode: null,
                hidden: false
              });
            }
          }
          if (errors.length > 0) {
            return {
              state: null,
              errors: errors,
              warnings: warnings
            };
          }
          var freeStatus = (_gs$freePoolStatus = gs.freePoolStatus) != null ? _gs$freePoolStatus : '재야';
          for (var _iterator6 = _createForOfIteratorHelperLoose(worldGenerals), _step6; !(_step6 = _iterator6()).done;) {
            var general = _step6.value;
            if (state.generals.has(general.code)) {
              continue;
            }
            state.generals.set(general.code, {
              code: general.code,
              factionId: null,
              cityCode: null,
              loyalty: gs.freePoolLoyalty,
              hp: general.stats.stamina,
              status: asGeneralStatus(freeStatus, _extends({}, gs, {
                generalStatuses: gs.generalStatuses,
                defaultGeneralStatus: freeStatus
              })),
              capturedByFactionId: null,
              prisonCityCode: null,
              hidden: false
            });
          }
          for (var _iterator7 = _createForOfIteratorHelperLoose(state.factions.values()), _step7; !(_step7 = _iterator7()).done;) {
            var _faction = _step7.value;
            for (var _iterator13 = _createForOfIteratorHelperLoose(_faction.cities), _step13; !(_step13 = _iterator13()).done;) {
              var _cityCode = _step13.value;
              var _city2 = state.cities.get(_cityCode);
              if (!_city2) {
                continue;
              }
              if (_city2.factionId === null) {
                _city2.factionId = _faction.id;
                _city2.troops = gs.initialTroopsPerCity;
                _city2.gold = gs.initialGoldPerCity;
                warnings.push("city " + _cityCode + " owned by " + _faction.id + " without assignment entry");
              }
            }
          }

          // Auto governor: lord if garrisoned, else highest politics.
          for (var _iterator8 = _createForOfIteratorHelperLoose(state.cities.values()), _step8; !(_step8 = _iterator8()).done;) {
            var _state$generalCatalog3, _state$generalCatalog4;
            var _city3 = _step8.value;
            if (!_city3.factionId || _city3.garrison.length === 0) {
              continue;
            }
            var _faction2 = state.getFaction(_city3.factionId);
            var gov = null;
            if (_faction2 && _city3.garrison.includes(_faction2.leaderCode)) {
              gov = _faction2.leaderCode;
            } else {
              var best = -1;
              for (var _iterator14 = _createForOfIteratorHelperLoose(_city3.garrison), _step14; !(_step14 = _iterator14()).done;) {
                var _state$generalCatalog, _state$generalCatalog2;
                var _code = _step14.value;
                var _pol = (_state$generalCatalog = (_state$generalCatalog2 = state.generalCatalog.get(_code)) == null ? void 0 : _state$generalCatalog2.stats.politics) != null ? _state$generalCatalog : 0;
                if (_pol > best) {
                  best = _pol;
                  gov = _code;
                }
              }
            }
            _city3.governorCode = gov;
            var pol = gov != null ? (_state$generalCatalog3 = (_state$generalCatalog4 = state.generalCatalog.get(gov)) == null ? void 0 : _state$generalCatalog4.stats.politics) != null ? _state$generalCatalog3 : 0 : null;
            var max = domesticActionsMax(pol, balance);
            _city3.actionsMax = max;
            _city3.actionsLeft = max;
          }

          // Auto advisor: highest intel in faction.
          for (var _iterator9 = _createForOfIteratorHelperLoose(state.factions.values()), _step9; !(_step9 = _iterator9()).done;) {
            var _faction3 = _step9.value;
            var bestCode = null;
            var bestIntel = -1;
            for (var _iterator15 = _createForOfIteratorHelperLoose(state.generals.values()), _step15; !(_step15 = _iterator15()).done;) {
              var _state$generalCatalog5, _state$generalCatalog6;
              var _g = _step15.value;
              if (_g.factionId !== _faction3.id || _g.status !== '대기') {
                continue;
              }
              var intel = (_state$generalCatalog5 = (_state$generalCatalog6 = state.generalCatalog.get(_g.code)) == null ? void 0 : _state$generalCatalog6.stats.intel) != null ? _state$generalCatalog5 : 0;
              if (intel > bestIntel) {
                bestIntel = intel;
                bestCode = _g.code;
              }
            }
            _faction3.advisorCode = bestCode;
          }
          for (var _iterator10 = _createForOfIteratorHelperLoose(state.factions.values()), _step10; !(_step10 = _iterator10()).done;) {
            var _faction4 = _step10.value;
            var food = 0;
            var troops = 0;
            var gold = 0;
            for (var _iterator16 = _createForOfIteratorHelperLoose(_faction4.cities), _step16; !(_step16 = _iterator16()).done;) {
              var _cityCode2 = _step16.value;
              var _city4 = state.cities.get(_cityCode2);
              if (!_city4 || _city4.factionId !== _faction4.id) {
                continue;
              }
              food += _city4.food;
              troops += _city4.troops;
              gold += _city4.gold;
            }
            _faction4.food = food;
            _faction4.troopsTotal = troops;
            _faction4.gold = gold;
          }
          return {
            state: state,
            errors: errors,
            warnings: warnings
          };
        };
        return ScenarioLoader;
      }());
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/SceneUiUtil.ts", ['cc'], function (exports) {
  var cclegacy, Node, Layers, Camera, Canvas, UITransform, Label, Color, Graphics;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
      Node = module.Node;
      Layers = module.Layers;
      Camera = module.Camera;
      Canvas = module.Canvas;
      UITransform = module.UITransform;
      Label = module.Label;
      Color = module.Color;
      Graphics = module.Graphics;
    }],
    execute: function () {
      exports({
        colorFromHex: colorFromHex,
        ensureCanvasCamera: ensureCanvasCamera,
        ensureLabel: ensureLabel,
        ensurePanelButton: ensurePanelButton,
        forwardButtonLabelHits: forwardButtonLabelHits,
        paintPanelButton: paintPanelButton
      });
      cclegacy._RF.push({}, "a7c3ekBK0RPEZwiiN0AESIz", "SceneUiUtil", undefined);

      /** Ensure Canvas has an ortho Camera so UI is not a black empty screen. */
      function ensureCanvasCamera(canvasNode, clearColor) {
        var camNode = canvasNode.getChildByName('UICamera');
        if (!camNode) {
          camNode = new Node('UICamera');
          canvasNode.insertChild(camNode, 0);
        }
        camNode.layer = Layers.Enum.UI_2D;
        var camera = camNode.getComponent(Camera);
        if (!camera) {
          camera = camNode.addComponent(Camera);
        }
        camera.projection = Camera.ProjectionType.ORTHO;
        camera.orthoHeight = 360;
        camera.near = 0;
        camera.far = 2000;
        camera.clearFlags = Camera.ClearFlag.SOLID_COLOR;
        camera.clearColor = clearColor;
        camera.visibility = Layers.Enum.UI_2D;
        camera.priority = 0;
        var canvas = canvasNode.getComponent(Canvas);
        if (!canvas) {
          canvas = canvasNode.addComponent(Canvas);
        }
        canvas.cameraComponent = camera;
        canvas.alignCanvasWithScreen = true;
        var ut = canvasNode.getComponent(UITransform);
        if (!ut) {
          ut = canvasNode.addComponent(UITransform);
        }
        ut.setContentSize(1280, 720);

        // Widget is optional — some web-desktop engine cuts omit the ui Widget class.
        tryAttachWidget(canvasNode);
        canvasNode.layer = Layers.Enum.UI_2D;
        return camera;
      }
      function tryAttachWidget(canvasNode) {
        var _g$js;
        var g = globalThis.cc;
        var WidgetCtor = g == null || (_g$js = g.js) == null || _g$js.getClassByName == null ? void 0 : _g$js.getClassByName('cc.Widget');
        if (!WidgetCtor) {
          return;
        }
        var widget = canvasNode.getComponent(WidgetCtor);
        if (!widget) {
          widget = canvasNode.addComponent(WidgetCtor);
        }
        var w = widget;
        w.isAlignTop = w.isAlignBottom = w.isAlignLeft = w.isAlignRight = true;
        w.top = w.bottom = w.left = w.right = 0;
      }
      function ensureLabel(parent, name, text, y, fontSize) {
        var node = parent.getChildByName(name);
        if (!node) {
          node = new Node(name);
          parent.addChild(node);
        }
        node.layer = Layers.Enum.UI_2D;
        node.setPosition(0, y, 0);
        var ut = node.getComponent(UITransform);
        if (!ut) {
          ut = node.addComponent(UITransform);
        }
        ut.setContentSize(1000, fontSize + 20);
        var label = node.getComponent(Label);
        if (!label) {
          label = node.addComponent(Label);
        }
        label.string = text;
        label.fontSize = fontSize;
        label.color = new Color(235, 225, 200, 255);
        label.horizontalAlign = Label.HorizontalAlign.CENTER;
        label.verticalAlign = Label.VerticalAlign.CENTER;
        return label;
      }

      /** B3 Fantasy defaults — dark red fill + silver stroke (no cream flat). */
      var DEFAULT_BTN_FILL = new Color(90, 40, 24, 255);
      var DEFAULT_BTN_STROKE = new Color(200, 200, 200, 255);
      var DEFAULT_BTN_LABEL = new Color(242, 230, 212, 255);

      /** Paint / recolor an existing panel button face (no cc.Button required). */
      function paintPanelButton(node, width, height, fill, stroke, labelColor) {
        if (fill === void 0) {
          fill = DEFAULT_BTN_FILL;
        }
        if (stroke === void 0) {
          stroke = DEFAULT_BTN_STROKE;
        }
        if (labelColor === void 0) {
          labelColor = DEFAULT_BTN_LABEL;
        }
        var ut = node.getComponent(UITransform);
        if (!ut) {
          ut = node.addComponent(UITransform);
        }
        ut.setContentSize(width, height);
        var g = node.getComponent(Graphics);
        if (!g) {
          g = node.addComponent(Graphics);
        }
        g.clear();
        g.fillColor = fill;
        g.roundRect(-width / 2, -height / 2, width, height, 6);
        g.fill();
        g.strokeColor = stroke;
        g.lineWidth = 2;
        g.roundRect(-width / 2, -height / 2, width, height, 6);
        g.stroke();
        var labelNode = node.getChildByName('Label');
        var label = labelNode == null ? void 0 : labelNode.getComponent(Label);
        if (label) {
          label.color = labelColor;
        }
      }
      function ensurePanelButton(parent, name, labelText, y, width, height, fill) {
        if (width === void 0) {
          width = 320;
        }
        if (height === void 0) {
          height = 56;
        }
        if (fill === void 0) {
          fill = DEFAULT_BTN_FILL;
        }
        var node = parent.getChildByName(name);
        if (!node) {
          node = new Node(name);
          parent.addChild(node);
        }
        node.layer = Layers.Enum.UI_2D;
        node.setPosition(0, y, 0);
        var ut = node.getComponent(UITransform);
        if (!ut) {
          ut = node.addComponent(UITransform);
        }
        ut.setContentSize(width, height);
        var labelNode = node.getChildByName('Label');
        if (!labelNode) {
          labelNode = new Node('Label');
          node.addChild(labelNode);
        }
        labelNode.layer = Layers.Enum.UI_2D;
        var lut = labelNode.getComponent(UITransform);
        if (!lut) {
          lut = labelNode.addComponent(UITransform);
        }
        // Readable label box; forward touches so parent still receives TOUCH_END.
        // Fixed ≥ UI_FONT_MIN (15) — never height-based shrink.
        var fontSize = 16;
        var pad = Math.max(4, Math.floor(Math.min(width, height) * 0.12));
        lut.setContentSize(Math.max(8, width - pad * 2), Math.max(8, height - pad * 2));
        lut.setAnchorPoint(0.5, 0.5);
        var label = labelNode.getComponent(Label);
        if (!label) {
          label = labelNode.addComponent(Label);
        }
        label.string = labelText;
        label.fontSize = fontSize;
        label.horizontalAlign = Label.HorizontalAlign.CENTER;
        label.verticalAlign = Label.VerticalAlign.CENTER;
        label.overflow = Label.Overflow.NONE;
        forwardButtonLabelHits(labelNode);
        paintPanelButton(node, width, height, fill);
        labelNode.setSiblingIndex(node.children.length - 1);
        return node;
      }

      /**
       * Label sits above TexBg for visibility, but must not swallow button clicks.
       * Forward pointer events to the parent button once, then stop bubbling.
       */
      function forwardButtonLabelHits(labelNode) {
        var _MOUSE_UP, _MOUSE_DOWN;
        var mouseUp = (_MOUSE_UP = Node.EventType.MOUSE_UP) != null ? _MOUSE_UP : 'mouse-up';
        var mouseDown = (_MOUSE_DOWN = Node.EventType.MOUSE_DOWN) != null ? _MOUSE_DOWN : 'mouse-down';
        var types = [Node.EventType.TOUCH_START, Node.EventType.TOUCH_END, Node.EventType.TOUCH_CANCEL, mouseDown, mouseUp];
        var _loop = function _loop() {
          var type = _types[_i];
          labelNode.off(type);
          labelNode.on(type, function (e) {
            var parent = labelNode.parent;
            if (parent) {
              parent.emit(type, e);
            }
            if (e) {
              e.propagationStopped = true;
            }
          });
        };
        for (var _i = 0, _types = types; _i < _types.length; _i++) {
          _loop();
        }
      }

      /** Parse #RRGGBB or #RGB into Cocos Color (alpha optional 0–255). */
      function colorFromHex(hex, alpha) {
        if (alpha === void 0) {
          alpha = 255;
        }
        var raw = hex.replace('#', '').trim();
        var r = 0;
        var g = 0;
        var b = 0;
        if (raw.length === 3) {
          r = parseInt(raw[0] + raw[0], 16);
          g = parseInt(raw[1] + raw[1], 16);
          b = parseInt(raw[2] + raw[2], 16);
        } else if (raw.length >= 6) {
          r = parseInt(raw.slice(0, 2), 16);
          g = parseInt(raw.slice(2, 4), 16);
          b = parseInt(raw.slice(4, 6), 16);
        }
        return new Color(r || 0, g || 0, b || 0, alpha);
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/Search.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './DomesticBudget.ts', './EnvoyScore.ts'], function (exports) {
  var _createForOfIteratorHelperLoose, cclegacy, canSpendDomesticAction, envoyScore, poachRate;
  return {
    setters: [function (module) {
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
    }, function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      canSpendDomesticAction = module.canSpendDomesticAction;
    }, function (module) {
      envoyScore = module.envoyScore;
      poachRate = module.poachRate;
    }],
    execute: function () {
      cclegacy._RF.push({}, "f81a4oJREdPfLatjKczk3sk", "Search", undefined);
      function clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
      }

      /**
       * Search (탐색): reveal 은닉 → 재야.
       * Poach (내응): enemy officer with loyalty ≤ poachLoyaltyMax.
       */
      var Search = exports('Search', /*#__PURE__*/function () {
        function Search() {}
        Search.searchRate = function searchRate(intel, charm, morale, balance) {
          var e = balance.envoy;
          return clamp(intel / 999 * e.searchIntelWeight + charm / 999 * e.searchCharmWeight + morale / 100 * e.searchMoraleWeight, e.searchMin, e.searchMax);
        };
        Search.apply = function apply(state, cmd, balance, rng) {
          var _balance$envoy$search, _balance$envoy;
          if (cmd.type !== '탐색') {
            return {
              command: cmd,
              ok: false,
              message: 'not search'
            };
          }
          if (!cmd.cityCode || cmd.generalCode === undefined) {
            return {
              command: cmd,
              ok: false,
              message: '탐색 needs cityCode, generalCode'
            };
          }
          var city = state.getCity(cmd.cityCode);
          if (!city || city.factionId !== cmd.factionId) {
            return {
              command: cmd,
              ok: false,
              message: 'invalid city'
            };
          }
          if (!canSpendDomesticAction(city.actionsLeft)) {
            return {
              command: cmd,
              ok: false,
              message: 'no domestic actions left'
            };
          }
          var officer = state.getGeneral(cmd.generalCode);
          var cat = state.generalCatalog.get(cmd.generalCode);
          if (!officer || !cat || officer.cityCode !== city.code || officer.status !== '대기') {
            return {
              command: cmd,
              ok: false,
              message: 'invalid search officer'
            };
          }
          var cost = (_balance$envoy$search = (_balance$envoy = balance.envoy) == null ? void 0 : _balance$envoy.searchGoldCost) != null ? _balance$envoy$search : 50;
          if (city.gold < cost) {
            return {
              command: cmd,
              ok: false,
              message: "insufficient gold for search (need " + cost + ")"
            };
          }
          city.gold -= cost;
          city.actionsLeft -= 1;
          var rate = this.searchRate(cat.stats.intel, cat.stats.charm, city.morale, balance);
          if (rng.next() >= rate) {
            return {
              command: cmd,
              ok: false,
              message: "\uD0D0\uC0C9 failed rate=" + rate.toFixed(3)
            };
          }
          var hidden = [].concat(state.generals.values()).filter(function (g) {
            return (g.status === '은닉' || g.hidden) && g.factionId === null;
          });
          if (hidden.length === 0) {
            return {
              command: cmd,
              ok: true,
              message: '탐색 success but no hidden officers nearby'
            };
          }
          var pick = hidden[rng.nextInt(0, hidden.length - 1)];
          pick.status = '재야';
          pick.hidden = false;
          return {
            command: cmd,
            ok: true,
            message: "\uD0D0\uC0C9 revealed " + pick.code
          };
        };
        Search.applyPoach = function applyPoach(state, cmd, balance, rng, alreadyRecruitedFaction) {
          var _balance$envoy$poachL, _balance$envoy2;
          if (cmd.type !== '내응') {
            return {
              command: cmd,
              ok: false,
              message: 'not poach'
            };
          }
          if (alreadyRecruitedFaction.has(cmd.factionId)) {
            return {
              command: cmd,
              ok: false,
              message: 'faction already recruited this turn'
            };
          }
          if (!cmd.cityCode || cmd.generalCode === undefined || !cmd.target) {
            return {
              command: cmd,
              ok: false,
              message: '내응 needs generalCode, cityCode, target'
            };
          }
          var city = state.getCity(cmd.cityCode);
          if (!city || city.factionId !== cmd.factionId) {
            return {
              command: cmd,
              ok: false,
              message: 'invalid city'
            };
          }
          if (!canSpendDomesticAction(city.actionsLeft)) {
            return {
              command: cmd,
              ok: false,
              message: 'no domestic actions left'
            };
          }
          var envoy = state.generalCatalog.get(cmd.generalCode);
          var envoyState = state.getGeneral(cmd.generalCode);
          if (!envoy || !envoyState || envoyState.cityCode !== city.code) {
            return {
              command: cmd,
              ok: false,
              message: 'envoy not in city'
            };
          }
          var targetCode = Number(cmd.target);
          var target = state.getGeneral(targetCode);
          if (!target || target.factionId === null || target.factionId === cmd.factionId) {
            return {
              command: cmd,
              ok: false,
              message: 'invalid poach target'
            };
          }
          for (var _iterator = _createForOfIteratorHelperLoose(state.factions.values()), _step; !(_step = _iterator()).done;) {
            var f = _step.value;
            if (f.leaderCode === targetCode) {
              return {
                command: cmd,
                ok: false,
                message: 'cannot poach a lord'
              };
            }
          }
          var maxL = (_balance$envoy$poachL = (_balance$envoy2 = balance.envoy) == null ? void 0 : _balance$envoy2.poachLoyaltyMax) != null ? _balance$envoy$poachL : 70;
          if (target.loyalty > maxL) {
            return {
              command: cmd,
              ok: false,
              message: "loyalty " + target.loyalty + " > " + maxL
            };
          }
          var score = envoyScore(envoy.stats.charm, envoy.stats.intel, envoy.stats.politics, balance);
          var rate = poachRate(score, target.loyalty, balance);
          city.actionsLeft -= 1;
          alreadyRecruitedFaction.add(cmd.factionId);
          if (rng.next() >= rate) {
            return {
              command: cmd,
              ok: false,
              message: "\uB0B4\uC751 failed target=" + targetCode + " rate=" + rate.toFixed(3)
            };
          }
          // Remove from old city garrison
          if (target.cityCode) {
            var oldCity = state.getCity(target.cityCode);
            if (oldCity) {
              oldCity.garrison = oldCity.garrison.filter(function (c) {
                return c !== targetCode;
              });
              if (oldCity.governorCode === targetCode) {
                oldCity.governorCode = null;
              }
            }
          }
          target.factionId = cmd.factionId;
          target.cityCode = city.code;
          target.status = '대기';
          target.loyalty = balance.gameState.initialLoyalty;
          if (!city.garrison.includes(targetCode)) {
            city.garrison.push(targetCode);
          }
          return {
            command: cmd,
            ok: true,
            message: "\uB0B4\uC751 success target=" + targetCode
          };
        };
        return Search;
      }());
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/SeededRng.ts", ['cc'], function (exports) {
  var cclegacy;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
    }],
    execute: function () {
      cclegacy._RF.push({}, "ffee9R7KHBDdK2Q7tC96/Xh", "SeededRng", undefined);
      /**
       * Deterministic RNG for reproducible game state (same seed → same sequence).
       */
      var SeededRng = exports('SeededRng', /*#__PURE__*/function () {
        function SeededRng(seed) {
          this.state = void 0;
          this.state = seed >>> 0;
        }
        var _proto = SeededRng.prototype;
        _proto.next = function next() {
          // LCG (Numerical Recipes)
          this.state = 1664525 * this.state + 1013904223 >>> 0;
          return this.state / 0x100000000;
        }

        /** Inclusive integer range. */;
        _proto.nextInt = function nextInt(min, max) {
          if (max < min) {
            return min;
          }
          return min + Math.floor(this.next() * (max - min + 1));
        };
        return SeededRng;
      }());
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/SilhouetteProvider.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './HexGrid.ts'], function (exports) {
  var _createForOfIteratorHelperLoose, _extends, cclegacy, hexKey, hexNeighbors, hexDistance;
  return {
    setters: [function (module) {
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
      _extends = module.extends;
    }, function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      hexKey = module.hexKey;
      hexNeighbors = module.hexNeighbors;
      hexDistance = module.hexDistance;
    }],
    execute: function () {
      exports({
        axialToOffset: axialToOffset,
        buildSilhouette: buildSilhouette,
        offsetToAxial: offsetToAxial,
        zoneAt: zoneAt
      });
      cclegacy._RF.push({}, "1cebc9DylpMkpIWbSBlM6ng", "SilhouetteProvider", undefined);

      /** Placement / continent zones used for city seeding and terrain. */

      /** Reference grid for World1 full-world silhouette (~70% recognizable). */
      var WORLD_DEFAULT_COLS = exports('WORLD_DEFAULT_COLS', 140);
      var WORLD_DEFAULT_ROWS = exports('WORLD_DEFAULT_ROWS', 72);
      var EAST_ASIA_DEFAULT_COLS = exports('EAST_ASIA_DEFAULT_COLS', 84);
      var EAST_ASIA_DEFAULT_ROWS = exports('EAST_ASIA_DEFAULT_ROWS', 56);

      /**
       * Full-world continent ellipses in offset col/row space (World1).
       * Distortion allowed; East Asia is denser for W1 city placement.
       */
      var WORLD_SILHOUETTE_BLOBS = exports('WORLD_SILHOUETTE_BLOBS', [
      // Americas
      {
        zone: 'north_america',
        cx: 22,
        cy: 22,
        rx: 18,
        ry: 14
      }, {
        zone: 'north_america',
        cx: 14,
        cy: 30,
        rx: 8,
        ry: 7
      }, {
        zone: 'south_america',
        cx: 30,
        cy: 48,
        rx: 10,
        ry: 16
      },
      // Europe / Africa / ME
      {
        zone: 'europe',
        cx: 58,
        cy: 16,
        rx: 14,
        ry: 8
      }, {
        zone: 'africa',
        cx: 60,
        cy: 40,
        rx: 14,
        ry: 18
      }, {
        zone: 'middle_east',
        cx: 74,
        cy: 28,
        rx: 10,
        ry: 7
      },
      // Asia core
      {
        zone: 'central_asia',
        cx: 86,
        cy: 22,
        rx: 12,
        ry: 8
      }, {
        zone: 'siberia',
        cx: 96,
        cy: 12,
        rx: 18,
        ry: 7
      }, {
        zone: 'india',
        cx: 90,
        cy: 38,
        rx: 11,
        ry: 11
      }, {
        zone: 'china',
        cx: 104,
        cy: 26,
        rx: 18,
        ry: 13
      }, {
        zone: 'china',
        cx: 112,
        cy: 18,
        rx: 10,
        ry: 8
      }, {
        zone: 'indochina',
        cx: 104,
        cy: 42,
        rx: 10,
        ry: 9
      }, {
        zone: 'korea',
        cx: 120,
        cy: 22,
        rx: 4,
        ry: 7
      }, {
        zone: 'japan',
        cx: 128,
        cy: 24,
        rx: 5,
        ry: 10
      }, {
        zone: 'japan',
        cx: 123,
        cy: 22,
        rx: 3,
        ry: 3
      },
      // Oceania
      {
        zone: 'oceania',
        cx: 122,
        cy: 54,
        rx: 11,
        ry: 7
      }]);

      /** Legacy East / South Asia silhouette (myth / fantasy fallback). */
      var EAST_ASIA_SILHOUETTE_BLOBS = exports('EAST_ASIA_SILHOUETTE_BLOBS', [{
        zone: 'china',
        cx: 44,
        cy: 26,
        rx: 26,
        ry: 16
      }, {
        zone: 'china',
        cx: 30,
        cy: 30,
        rx: 14,
        ry: 11
      }, {
        zone: 'china',
        cx: 54,
        cy: 16,
        rx: 12,
        ry: 9
      }, {
        zone: 'india',
        cx: 16,
        cy: 40,
        rx: 13,
        ry: 12
      }, {
        zone: 'indochina',
        cx: 38,
        cy: 46,
        rx: 11,
        ry: 9
      }, {
        zone: 'korea',
        cx: 62,
        cy: 18,
        rx: 5,
        ry: 8
      }, {
        zone: 'japan',
        cx: 72,
        cy: 22,
        rx: 6,
        ry: 11
      }, {
        zone: 'japan',
        cx: 67,
        cy: 20,
        rx: 4,
        ry: 3
      }]);
      var ZONE_CENTERS = exports('ZONE_CENTERS', {
        china: {
          col: 104,
          row: 26
        },
        korea: {
          col: 120,
          row: 22
        },
        japan: {
          col: 128,
          row: 24
        },
        india: {
          col: 90,
          row: 38
        },
        indochina: {
          col: 104,
          row: 42
        },
        central_asia: {
          col: 86,
          row: 22
        },
        siberia: {
          col: 96,
          row: 12
        },
        middle_east: {
          col: 74,
          row: 28
        },
        europe: {
          col: 58,
          row: 16
        },
        africa: {
          col: 60,
          row: 40
        },
        north_america: {
          col: 22,
          row: 22
        },
        south_america: {
          col: 30,
          row: 48
        },
        oceania: {
          col: 122,
          row: 54
        }
      });
      function buildSilhouette(scope, cols, rows) {
        var blobs = scope === 'world' ? WORLD_SILHOUETTE_BLOBS : EAST_ASIA_SILHOUETTE_BLOBS;
        var refCols = scope === 'world' ? WORLD_DEFAULT_COLS : EAST_ASIA_DEFAULT_COLS;
        var refRows = scope === 'world' ? WORLD_DEFAULT_ROWS : EAST_ASIA_DEFAULT_ROWS;
        var sx = cols / refCols;
        var sy = rows / refRows;
        var land = [];
        var sea = [];
        var landZone = new Map();
        for (var row = 0; row < rows; row += 1) {
          for (var col = 0; col < cols; col += 1) {
            var h = offsetToAxial(col, row);
            var zone = zoneAt(col, row, blobs, sx, sy);
            if (zone) {
              land.push(h);
              landZone.set(hexKey(h), zone);
            } else {
              sea.push(h);
            }
          }
        }
        connectLandComponents(land, landZone, cols, rows);
        // Bridging may convert former sea cells into land — rebuild sea from land set.
        var landKeys = new Set(land.map(hexKey));
        sea.length = 0;
        for (var _row = 0; _row < rows; _row += 1) {
          for (var _col = 0; _col < cols; _col += 1) {
            var _h = offsetToAxial(_col, _row);
            if (!landKeys.has(hexKey(_h))) {
              sea.push(_h);
            }
          }
        }
        return {
          land: land,
          sea: sea,
          landZone: landZone,
          cols: cols,
          rows: rows,
          scope: scope
        };
      }
      function zoneAt(col, row, blobs, sx, sy) {
        var best = null;
        var bestScore = Number.POSITIVE_INFINITY;
        for (var _iterator = _createForOfIteratorHelperLoose(blobs), _step; !(_step = _iterator()).done;) {
          var b = _step.value;
          var rx = Math.max(0.5, b.rx * sx);
          var ry = Math.max(0.5, b.ry * sy);
          var nx = (col - b.cx * sx) / rx;
          var ny = (row - b.cy * sy) / ry;
          var score = nx * nx + ny * ny;
          if (score <= 1 && score < bestScore) {
            bestScore = score;
            best = b.zone;
          }
        }
        return best;
      }
      function offsetToAxial(col, row) {
        var q = col - (row - (row & 1)) / 2;
        var r = row;
        return {
          q: q,
          r: r
        };
      }
      function axialToOffset(h) {
        var col = h.q + (h.r - (h.r & 1)) / 2;
        return {
          col: col,
          row: h.r
        };
      }
      function connectLandComponents(land, landZone, cols, rows) {
        if (land.length === 0) {
          return;
        }
        var set = new Set(land.map(hexKey));
        var components = floodComponents(land);
        if (components.length <= 1) {
          return;
        }
        components.sort(function (a, b) {
          return b.length - a.length;
        });
        var main = components[0];
        for (var i = 1; i < components.length; i += 1) {
          bridgeComponents(main, components[i], set, land, landZone, cols, rows);
        }
      }
      function floodComponents(land) {
        var set = new Set(land.map(hexKey));
        var seen = new Set();
        var out = [];
        for (var _iterator2 = _createForOfIteratorHelperLoose(land), _step2; !(_step2 = _iterator2()).done;) {
          var start = _step2.value;
          var sk = hexKey(start);
          if (seen.has(sk)) {
            continue;
          }
          var comp = [];
          var q = [start];
          seen.add(sk);
          while (q.length > 0) {
            var cur = q.shift();
            comp.push(cur);
            for (var _iterator3 = _createForOfIteratorHelperLoose(hexNeighbors(cur)), _step3; !(_step3 = _iterator3()).done;) {
              var n = _step3.value;
              var k = hexKey(n);
              if (!set.has(k) || seen.has(k)) {
                continue;
              }
              seen.add(k);
              q.push(n);
            }
          }
          out.push(comp);
        }
        return out;
      }
      function bridgeComponents(main, island, set, land, landZone, cols, rows) {
        var _ref, _landZone$get;
        var bestA = main[0];
        var bestB = island[0];
        var bestD = hexDistance(bestA, bestB);
        for (var _iterator4 = _createForOfIteratorHelperLoose(main), _step4; !(_step4 = _iterator4()).done;) {
          var a = _step4.value;
          for (var _iterator6 = _createForOfIteratorHelperLoose(island), _step6; !(_step6 = _iterator6()).done;) {
            var b = _step6.value;
            var d = hexDistance(a, b);
            if (d < bestD) {
              bestD = d;
              bestA = a;
              bestB = b;
            }
          }
        }
        var cur = _extends({}, bestA);
        var zone = (_ref = (_landZone$get = landZone.get(hexKey(bestB))) != null ? _landZone$get : landZone.get(hexKey(bestA))) != null ? _ref : 'china';
        while (hexDistance(cur, bestB) > 1) {
          var step = greedyStep(cur, bestB);
          var k = hexKey(step);
          var _axialToOffset = axialToOffset(step),
            col = _axialToOffset.col;
          if (!set.has(k) && col >= 0 && col < cols && step.r >= 0 && step.r < rows) {
            set.add(k);
            land.push(step);
            landZone.set(k, zone);
            main.push(step);
          }
          cur = step;
          if (hexDistance(cur, bestB) >= bestD + 5) {
            break;
          }
        }
        for (var _iterator5 = _createForOfIteratorHelperLoose(island), _step5; !(_step5 = _iterator5()).done;) {
          var h = _step5.value;
          main.push(h);
        }
      }
      function greedyStep(from, to) {
        var best = from;
        var bestD = hexDistance(from, to);
        for (var _iterator7 = _createForOfIteratorHelperLoose(hexNeighbors(from)), _step7; !(_step7 = _iterator7()).done;) {
          var n = _step7.value;
          var d = hexDistance(n, to);
          if (d < bestD) {
            bestD = d;
            best = n;
          }
        }
        return best;
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/StartSetupOverlay.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './OfficerPick.ts', './SceneUiUtil.ts', './Rtk14HudBuilder.ts', './Rtk14UiTheme.ts', './DomesticScroll.ts'], function (exports) {
  var _createForOfIteratorHelperLoose, cclegacy, Node, Label, UITransform, OfficerPick, ensureLabel, ensurePanelButton, paintDomesticChrome, styleMenuSlatButton, ensureWatermarkTitle, rtkColor, RTK14, createDomesticScroll, clearScrollContent, layoutScrollColumn;
  return {
    setters: [function (module) {
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
    }, function (module) {
      cclegacy = module.cclegacy;
      Node = module.Node;
      Label = module.Label;
      UITransform = module.UITransform;
    }, function (module) {
      OfficerPick = module.OfficerPick;
    }, function (module) {
      ensureLabel = module.ensureLabel;
      ensurePanelButton = module.ensurePanelButton;
    }, function (module) {
      paintDomesticChrome = module.paintDomesticChrome;
      styleMenuSlatButton = module.styleMenuSlatButton;
    }, function (module) {
      ensureWatermarkTitle = module.ensureWatermarkTitle;
      rtkColor = module.rtkColor;
      RTK14 = module.RTK14;
    }, function (module) {
      createDomesticScroll = module.createDomesticScroll;
      clearScrollContent = module.clearScrollContent;
      layoutScrollColumn = module.layoutScrollColumn;
    }],
    execute: function () {
      exports({
        bindSetupScrollClicks: bindSetupScrollClicks,
        buildStartSetupOverlay: buildStartSetupOverlay
      });
      cclegacy._RF.push({}, "709378AQQVLjolplylR0La8", "StartSetupOverlay", undefined);
      var W = 720;
      var H = 520;

      /**
       * New-game setup: (1) home city pick (2) officer pick ≤20.
       */
      function buildStartSetupOverlay(parent, nodeName) {
        if (nodeName === void 0) {
          nodeName = 'StartSetupOverlay';
        }
        var root = parent.getChildByName(nodeName);
        if (root) {
          root.destroy();
        }
        root = new Node(nodeName);
        parent.addChild(root);
        paintDomesticChrome(root, W, H);
        ensureWatermarkTitle(root, 'SetupWm', '시작', 100);
        root.setPosition(0, 0, 0);
        root.active = false;
        var title = ensureLabel(root, 'SetupTitle', '본거지 선택', 0, 20);
        title.node.setPosition(0, H / 2 - 36, 0);
        title.horizontalAlign = Label.HorizontalAlign.CENTER;
        title.color = rtkColor(RTK14.goldLight, 255);
        var countLabel = ensureLabel(root, 'SetupCount', '', 0, 14);
        countLabel.node.setPosition(0, H / 2 - 64, 0);
        countLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
        countLabel.color = rtkColor(RTK14.ink, 255);
        var hint = ensureLabel(root, 'SetupHint', '', 0, 12);
        hint.node.setPosition(0, H / 2 - 88, 0);
        hint.horizontalAlign = Label.HorizontalAlign.CENTER;
        hint.color = rtkColor(RTK14.ink, 220);
        var hintUt = hint.node.getComponent(UITransform);
        if (hintUt) {
          hintUt.setContentSize(W - 40, 24);
        }
        var sortKeys = [{
          key: 'force',
          label: '무력'
        }, {
          key: 'intel',
          label: '지력'
        }, {
          key: 'politics',
          label: '정치'
        }, {
          key: 'charm',
          label: '매력'
        }, {
          key: 'name',
          label: '이름'
        }];
        sortKeys.forEach(function (s, i) {
          var btn = ensurePanelButton(root, "Sort_" + s.key, s.label, 0, 72, 26);
          styleMenuSlatButton(btn, s.label, 72, 26, false);
          btn.setPosition(-240 + i * 80, H / 2 - 120, 0);
        });
        var scroll = createDomesticScroll(root, 'SetupScroll', W - 80, H - 220);
        scroll.root.setPosition(0, -20, 0);
        var nextBtn = ensurePanelButton(root, 'SetupNext', '다음', 0, 160, 36);
        styleMenuSlatButton(nextBtn, '다음', 160, 36, true);
        nextBtn.setPosition(-100, -H / 2 + 40, 0);
        var skipBtn = ensurePanelButton(root, 'SetupSkip', '기본만', 0, 160, 36);
        styleMenuSlatButton(skipBtn, '기본만', 160, 36, false);
        skipBtn.setPosition(100, -H / 2 + 40, 0);
        var setSortVisible = function setSortVisible(visible) {
          for (var _i = 0, _sortKeys = sortKeys; _i < _sortKeys.length; _i++) {
            var s = _sortKeys[_i];
            var btn = root.getChildByName("Sort_" + s.key);
            if (btn) {
              btn.active = visible;
            }
          }
        };
        return {
          root: root,
          show: function show() {
            root.active = true;
          },
          hide: function hide() {
            root.active = false;
          },
          setPhase: function setPhase(p) {
            if (p === 'city') {
              var _nextBtn$getChildByNa, _nextBtn$getChildByNa2;
              title.string = '본거지 도시 선택';
              hint.string = '시나리오 아군 도시 중 하나를 본거지로 고르고 [다음]을 누르십시오.';
              countLabel.string = '1 / 1 도시';
              nextBtn.getComponentInChildren == null || nextBtn.getComponentInChildren(Label);
              styleMenuSlatButton(nextBtn, '다음 (무장 선택)', 160, 36, true);
              var nl = (_nextBtn$getChildByNa = (_nextBtn$getChildByNa2 = nextBtn.getChildByName('Label')) == null ? void 0 : _nextBtn$getChildByNa2.getComponent(Label)) != null ? _nextBtn$getChildByNa : nextBtn.getComponentInChildren(Label);
              if (nl) {
                nl.string = '다음';
              }
              setSortVisible(false);
            } else {
              var _nextBtn$getChildByNa3, _nextBtn$getChildByNa4;
              title.string = '초기 인재 선택';
              hint.string = '능력치 정렬 후 최대 20명(군주 포함). 12명까지 본거지, 나머지는 예비.';
              styleMenuSlatButton(nextBtn, '확정', 160, 36, true);
              var _nl = (_nextBtn$getChildByNa3 = (_nextBtn$getChildByNa4 = nextBtn.getChildByName('Label')) == null ? void 0 : _nextBtn$getChildByNa4.getComponent(Label)) != null ? _nextBtn$getChildByNa3 : nextBtn.getComponentInChildren(Label);
              if (_nl) {
                _nl.string = '확정';
              }
              setSortVisible(true);
            }
          },
          refreshCities: function refreshCities(opts) {
            var _opts$candidates$find, _opts$candidates$find2;
            clearScrollContent(scroll.content);
            countLabel.string = opts.selected ? "\uC120\uD0DD: " + ((_opts$candidates$find = (_opts$candidates$find2 = opts.candidates.find(function (c) {
              return c.code === opts.selected;
            })) == null ? void 0 : _opts$candidates$find2.name) != null ? _opts$candidates$find : opts.selected) : "\uD6C4\uBCF4 " + opts.candidates.length + "\uC131 \u2014 \uD558\uB098\uB97C \uACE0\uB974\uC2ED\uC2DC\uC624";
            for (var _iterator = _createForOfIteratorHelperLoose(opts.candidates), _step; !(_step = _iterator()).done;) {
              var c = _step.value;
              var on = opts.selected === c.code;
              var label = (on ? '●' : '○') + " " + c.name + " (" + c.code + ")  \uC778\uAD6C" + c.population + "  \uC8FC\uB454" + c.garrisonCount;
              var btn = ensurePanelButton(scroll.content, "City_" + c.code, label, 0, scroll.viewWidth - 8, 30, rtkColor(RTK14.boxFillDark, on ? 245 : 200));
              styleMenuSlatButton(btn, label, scroll.viewWidth - 8, 30, on);
              btn.name = "City_" + c.code;
            }
            layoutScrollColumn(scroll.content, scroll.viewWidth, 4);
          },
          refreshOfficers: function refreshOfficers(opts) {
            clearScrollContent(scroll.content);
            var reserve = Math.max(0, opts.selected.size - 12);
            countLabel.string = reserve > 0 ? opts.selected.size + " / " + opts.maxSelect + " (\uC608\uBE44 " + reserve + ")" : opts.selected.size + " / " + opts.maxSelect;
            var sorted = OfficerPick.sort(opts.candidates, opts.sortKey, opts.ascending);
            for (var _iterator2 = _createForOfIteratorHelperLoose(sorted), _step2; !(_step2 = _iterator2()).done;) {
              var g = _step2.value;
              var locked = opts.lockedLord === g.code;
              var on = opts.selected.has(g.code);
              var label = (on || locked ? '●' : '○') + " " + g.name + "  \uBB34" + g.stats.force + " \uC9C0" + g.stats.intel + " \uC815" + g.stats.politics + " \uB9E4" + g.stats.charm;
              var btn = ensurePanelButton(scroll.content, "Pick_" + g.code, label, 0, scroll.viewWidth - 8, 28, rtkColor(RTK14.boxFillDark, locked || on ? 245 : 200));
              styleMenuSlatButton(btn, label, scroll.viewWidth - 8, 28, on || locked);
              btn.name = "Pick_" + g.code;
            }
            layoutScrollColumn(scroll.content, scroll.viewWidth, 4);
          }
        };
      }
      function bindSetupScrollClicks(overlay, bind, onCity, onOfficer) {
        var _scrollRoot$children$, _view$getChildByName;
        var scrollRoot = overlay.root.getChildByName('SetupScroll');
        var view = (_scrollRoot$children$ = scrollRoot == null ? void 0 : scrollRoot.children.find(function (c) {
          return c.name === 'view';
        })) != null ? _scrollRoot$children$ : scrollRoot == null ? void 0 : scrollRoot.children[0];
        var content = (_view$getChildByName = view == null ? void 0 : view.getChildByName('content')) != null ? _view$getChildByName : view == null ? void 0 : view.children[0];
        if (!content) {
          return;
        }
        var _loop = function _loop() {
          var child = _step3.value;
          if (child.name.startsWith('City_')) {
            var _code = child.name.slice('City_'.length);
            bind(child, function () {
              return onCity(_code);
            });
          } else if (child.name.startsWith('Pick_')) {
            var _code2 = Number(child.name.slice('Pick_'.length));
            if (Number.isFinite(_code2)) {
              bind(child, function () {
                return onOfficer(_code2);
              });
            }
          }
        };
        for (var _iterator3 = _createForOfIteratorHelperLoose(content.children), _step3; !(_step3 = _iterator3()).done;) {
          _loop();
        }
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/StrategyHud.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './WorldHexGeom.ts', './SceneUiUtil.ts', './Rtk14UiTheme.ts', './Rtk14UiTextures.ts', './Rtk14HudBuilder.ts', './InfoBoxText.ts'], function (exports) {
  var _extends, cclegacy, Graphics, Label, UITransform, Node, Layers, Color, hexToPixel, ensureLabel, forwardButtonLabelHits, ensurePanelButton, paintPortraitRing, applyInkLabel, applyGoldLabel, rtkColor, RTK14, applyParchmentLabel, paintParchmentPanel, applyFantasyBox, applyUiSprite, clearNodeGraphics, styleMenuSlatButton, resolveUiTextInset, UI_FONT_MIN, UI_TEXT_INSET_MIN, UI_FONT_TITLE, UI_FONT_BODY, infoBoxLabelLayout, resolveUiFontSize, selectInfoBoxTier, UI_TEXT_INSET;
  return {
    setters: [function (module) {
      _extends = module.extends;
    }, function (module) {
      cclegacy = module.cclegacy;
      Graphics = module.Graphics;
      Label = module.Label;
      UITransform = module.UITransform;
      Node = module.Node;
      Layers = module.Layers;
      Color = module.Color;
    }, function (module) {
      hexToPixel = module.hexToPixel;
    }, function (module) {
      ensureLabel = module.ensureLabel;
      forwardButtonLabelHits = module.forwardButtonLabelHits;
      ensurePanelButton = module.ensurePanelButton;
    }, function (module) {
      paintPortraitRing = module.paintPortraitRing;
      applyInkLabel = module.applyInkLabel;
      applyGoldLabel = module.applyGoldLabel;
      rtkColor = module.rtkColor;
      RTK14 = module.RTK14;
      applyParchmentLabel = module.applyParchmentLabel;
      paintParchmentPanel = module.paintParchmentPanel;
    }, function (module) {
      applyFantasyBox = module.applyFantasyBox;
      applyUiSprite = module.applyUiSprite;
      clearNodeGraphics = module.clearNodeGraphics;
    }, function (module) {
      styleMenuSlatButton = module.styleMenuSlatButton;
    }, function (module) {
      resolveUiTextInset = module.resolveUiTextInset;
      UI_FONT_MIN = module.UI_FONT_MIN;
      UI_TEXT_INSET_MIN = module.UI_TEXT_INSET_MIN;
      UI_FONT_TITLE = module.UI_FONT_TITLE;
      UI_FONT_BODY = module.UI_FONT_BODY;
      infoBoxLabelLayout = module.infoBoxLabelLayout;
      resolveUiFontSize = module.resolveUiFontSize;
      selectInfoBoxTier = module.selectInfoBoxTier;
      UI_TEXT_INSET = module.UI_TEXT_INSET;
    }],
    execute: function () {
      exports({
        buildAdviceLogTabBar: buildAdviceLogTabBar,
        buildCityContextCard: buildCityContextCard,
        buildMinimapHud: buildMinimapHud,
        buildStrategyFactionCard: buildStrategyFactionCard,
        buildStubOverlayPanel: buildStubOverlayPanel,
        ensurePanelCloseButton: ensurePanelCloseButton,
        pointHitsNested: pointHitsNested,
        refreshCityContextActions: refreshCityContextActions,
        refreshCityContextCard: refreshCityContextCard,
        styleCommandRailSlot: styleCommandRailSlot
      });
      cclegacy._RF.push({}, "a8c3eHyW0dNmp4hf2wNS4oZ", "StrategyHud", undefined);

      /** Apply guide-box text rules: LEFT + CENTER, inset ≥ UI_TEXT_INSET_MIN. */
      function applyGuideBoxLabel(label, boxW, boxH, opts) {
        var _opts$padding;
        var padding = (_opts$padding = opts == null ? void 0 : opts.padding) != null ? _opts$padding : resolveUiTextInset(boxW, boxH);
        var layout = infoBoxLabelLayout(boxW, boxH, _extends({}, opts, {
          padding: padding
        }));
        if ((opts == null ? void 0 : opts.fontSize) != null) {
          label.fontSize = resolveUiFontSize(opts.fontSize);
        } else if (label.fontSize < UI_FONT_MIN) {
          label.fontSize = UI_FONT_MIN;
        }
        label.horizontalAlign = Label.HorizontalAlign.LEFT;
        label.verticalAlign = Label.VerticalAlign.CENTER;
        label.overflow = Label.Overflow.CLAMP;
        var ut = label.node.getComponent(UITransform);
        if (ut) {
          ut.setContentSize(layout.w, layout.h);
          ut.setAnchorPoint(0, 0.5);
        }
        label.node.setPosition(layout.x, layout.y, 0);
      }

      /**
       * Strategy HUD geometry (canvas-local 1280×720).
       * Layout principles from OSS strategy UIs (Freeciv density, BosWars resource row,
       * VibeWars toolbar+minimap, OpenHexEmpire dark tabs, 0 A.D. edge chrome).
       * Original PIL textures only — no KOEI assets.
       */
      /**
       * Menu/HUD chrome ≈ 60% prior size; WORLD_HEX_SIZE stays 72.
       *
       * Safe zones (canvas 1280×720, origin center):
       * - Left (x ≲ −300): faction card + proceed + command rail only
       * - Right/center: at most one detail panel (context | domestic | stub)
       * - Bottom: advice|log bar only
       * - Bottom-right: minimap only
       */
      var STRATEGY_HUD = exports('STRATEGY_HUD', {
        cardX: -400,
        cardY: 300,
        cardW: 250,
        cardH: 96,
        portraitR: 28,
        /** Portrait sits left of parchment content (not under resource text). */
        portraitLocalX: -118,
        resourceRowY: -30,
        railX: -560,
        railTopY: 140,
        railGap: 36,
        /** Wide enough for icon + 2-char Korean label at UI_FONT_MIN. */
        railW: 128,
        railH: 36,
        tabBarX: -20,
        tabBarY: -322,
        tabBarW: 620,
        tabBarH: 44,
        /** Right-side city context — never overlaps left HUD. */
        cityCardX: 380,
        cityCardY: 20,
        cityCardW: 340,
        /** Extra height for larger body fonts + action row. */
        cityCardH: 300,
        cityActionH: 34,
        cityActionGap: 6,
        minimapX: 530,
        minimapY: -255,
        minimapW: 150,
        minimapH: 120,
        /** Stub centered with margin; X stays inside frame. */
        stubX: 120,
        stubY: 20,
        stubW: 480,
        stubH: 340,
        closeSize: 22
      });
      var COMMAND_RAIL_SLOTS = exports('COMMAND_RAIL_SLOTS', [{
        id: 'appoint',
        label: '임면',
        icon: 'icon_cmd_appoint'
      }, {
        id: 'march',
        label: '계략',
        icon: 'icon_cmd_march'
      }, {
        id: 'diplomacy',
        label: '외교',
        icon: 'icon_cmd_diplo'
      }, {
        id: 'recruit',
        label: '인재',
        icon: 'icon_cmd_recruit'
      }, {
        id: 'info',
        label: '정보',
        icon: 'icon_cmd_info'
      }, {
        id: 'log',
        label: '로그',
        icon: 'icon_cmd_log'
      }]);
      function ensureUiNode(parent, name) {
        var n = parent.getChildByName(name);
        if (!n) {
          n = new Node(name);
          parent.addChild(n);
        }
        n.layer = Layers.Enum.UI_2D;
        return n;
      }
      function ensureSized(node, w, h) {
        var ut = node.getComponent(UITransform);
        if (!ut) {
          ut = node.addComponent(UITransform);
        }
        ut.setContentSize(w, h);
        return ut;
      }

      /** Drop shadow plate under faction card (Graphics — soft). */
      function paintCardShadow(g, w, h) {
        g.clear();
        g.fillColor = new Color(0, 0, 0, 90);
        g.roundRect(-w / 2 + 6, -h / 2 - 8, w, h, 12);
        g.fill();
      }

      /**
       * Thick-framed faction card: vertical stack
       * date → lord → resource row (icon+number, spaced) ; rank badge outside right.
       */
      function buildStrategyFactionCard(parent) {
        var _shadow$getComponent, _portrait$getComponen, _badge$getComponent;
        var root = ensureUiNode(parent, 'RtkPlayerCard');
        root.setPosition(STRATEGY_HUD.cardX, STRATEGY_HUD.cardY, 0);
        ensureSized(root, STRATEGY_HUD.cardW, STRATEGY_HUD.cardH);
        var shadow = ensureUiNode(root, 'CardShadow');
        shadow.setPosition(0, 0, 0);
        ensureSized(shadow, 2, 2);
        var sg = (_shadow$getComponent = shadow.getComponent(Graphics)) != null ? _shadow$getComponent : shadow.addComponent(Graphics);
        paintCardShadow(sg, STRATEGY_HUD.cardW, STRATEGY_HUD.cardH);
        shadow.setSiblingIndex(0);

        // B3 Fantasy UI Box — single silver-filigree plate (9-slice).
        var boxOk = applyFantasyBox(root, STRATEGY_HUD.cardW, STRATEGY_HUD.cardH, 'normal', 'CardFantasyBox', 1);
        if (!boxOk) {
          applyUiSprite(root, 'thick_frame', STRATEGY_HUD.cardW, STRATEGY_HUD.cardH, 'CardThickFrame', 1);
        }
        var portrait = ensureUiNode(root, 'Portrait');
        portrait.setPosition(STRATEGY_HUD.portraitLocalX, 4, 0);
        var pr = STRATEGY_HUD.portraitR;
        ensureSized(portrait, pr * 2 + 8, pr * 2 + 8);
        var pg = (_portrait$getComponen = portrait.getComponent(Graphics)) != null ? _portrait$getComponen : portrait.addComponent(Graphics);
        if (!applyUiSprite(portrait, 'portrait_ring', pr * 2 + 8, pr * 2 + 8)) {
          paintPortraitRing(pg, pr);
        }
        portrait.setSiblingIndex(root.children.length - 1);

        // Text column to the right of portrait (LEFT + CENTER, chrome-aware inset).
        var pad = resolveUiTextInset(STRATEGY_HUD.cardW, STRATEGY_HUD.cardH);
        var colX = -STRATEGY_HUD.cardW / 2 + pad + STRATEGY_HUD.portraitR * 2 + 16;
        var turnLabel = ensureLabel(root, 'TurnText', '190년 1월 상순', 0, 10);
        turnLabel.node.setPosition(colX, STRATEGY_HUD.cardH / 2 - pad - 7, 0);
        turnLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        turnLabel.verticalAlign = Label.VerticalAlign.CENTER;
        turnLabel.overflow = Label.Overflow.CLAMP;
        applyInkLabel(turnLabel, UI_FONT_BODY);
        var turnUt = turnLabel.node.getComponent(UITransform);
        if (turnUt) {
          turnUt.setContentSize(Math.max(1, STRATEGY_HUD.cardW / 2 - pad), 14);
          turnUt.setAnchorPoint(0, 0.5);
        }
        var lordLabel = ensureLabel(root, 'LordText', '군주', 0, 12);
        lordLabel.node.setPosition(colX, 10, 0);
        lordLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        lordLabel.verticalAlign = Label.VerticalAlign.CENTER;
        lordLabel.overflow = Label.Overflow.CLAMP;
        applyGoldLabel(lordLabel, 12);
        var lordUt = lordLabel.node.getComponent(UITransform);
        if (lordUt) {
          lordUt.setContentSize(Math.max(1, STRATEGY_HUD.cardW / 2 - pad), 16);
          lordUt.setAnchorPoint(0, 0.5);
        }

        // Resource row: [icon][value] × 3 with fixed column pitch (no label/icon overlap).
        var resRow = ensureUiNode(root, 'ResourceRow');
        resRow.setPosition(colX + 70, -STRATEGY_HUD.cardH / 2 + pad + 12, 0);
        ensureSized(resRow, 210, 20);
        var colPitch = 70;
        var placeResource = function placeResource(iconName, iconKey, labelName, defaultText, col) {
          var x0 = -colPitch + col * colPitch;
          var icon = ensureUiNode(resRow, iconName);
          icon.setPosition(x0 - 28, 0, 0);
          ensureSized(icon, 14, 14);
          applyUiSprite(icon, iconKey, 14, 14);
          var label = ensureLabel(resRow, labelName, defaultText, 0, 9);
          label.node.setPosition(x0 - 18, 0, 0);
          label.horizontalAlign = Label.HorizontalAlign.LEFT;
          label.verticalAlign = Label.VerticalAlign.CENTER;
          label.overflow = Label.Overflow.CLAMP;
          applyInkLabel(label, UI_FONT_BODY);
          var ut = label.node.getComponent(UITransform);
          if (ut) {
            ut.setContentSize(52, 14);
            ut.setAnchorPoint(0, 0.5);
          }
          return label;
        };
        var goldLabel = placeResource('IconGold', 'icon_gold', 'GoldText', '0', 0);
        var foodLabel = placeResource('IconFood', 'icon_food', 'FoodText', '0', 1);
        var ordersLabel = placeResource('IconOrders', 'icon_orders', 'OrdersText', '0', 2);

        // Rank badge outside card (right margin) — does not cover resource icons.
        var badge = ensureUiNode(root, 'RankBadge');
        badge.setPosition(STRATEGY_HUD.cardW / 2 + 22, 8, 0);
        ensureSized(badge, 30, 30);
        var bg = (_badge$getComponent = badge.getComponent(Graphics)) != null ? _badge$getComponent : badge.addComponent(Graphics);
        bg.clear();
        bg.fillColor = rtkColor(RTK14.bronze, 255);
        bg.circle(0, 0, 13);
        bg.fill();
        bg.strokeColor = rtkColor(RTK14.silver, 255);
        bg.lineWidth = 1.5;
        bg.circle(0, 0, 13);
        bg.stroke();
        var rankLabel = ensureLabel(badge, 'RankText', '왕도\nLv.1', 0, 7);
        rankLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
        applyInkLabel(rankLabel, UI_FONT_MIN);
        var rUt = rankLabel.node.getComponent(UITransform);
        if (rUt) {
          rUt.setContentSize(28, 26);
        }

        // Hide legacy InfoBar if a previous build left one (prevents double parchment).
        var legacyInfo = root.getChildByName('InfoBar');
        if (legacyInfo) {
          legacyInfo.active = false;
        }
        return {
          root: root,
          turnLabel: turnLabel,
          lordLabel: lordLabel,
          ordersLabel: ordersLabel,
          rankLabel: rankLabel,
          goldLabel: goldLabel,
          foodLabel: foodLabel
        };
      }

      /** Style a command-rail slot: icon + label + selected chrome. */
      function styleCommandRailSlot(btn, labelText, iconKey, selected, enabled) {
        if (enabled === void 0) {
          enabled = true;
        }
        var w = STRATEGY_HUD.railW;
        var h = STRATEGY_HUD.railH;
        ensureSized(btn, w, h);
        var texOk = applyFantasyBox(btn, w, h, selected ? 'select' : 'normal', 'TexBg', 0);
        if (!texOk) {
          styleMenuSlatButton(btn, labelText, w, h, selected);
        } else {
          clearNodeGraphics(btn);
        }
        var railPad = UI_TEXT_INSET_MIN;
        var iconSize = 16;
        var icon = ensureUiNode(btn, 'CmdIcon');
        icon.setPosition(-w / 2 + railPad + iconSize / 2, 0, 0);
        ensureSized(icon, iconSize, iconSize);
        applyUiSprite(icon, iconKey, iconSize, iconSize);
        icon.setSiblingIndex(btn.children.length - 1);
        var labelNode = btn.getChildByName('Label');
        if (!labelNode) {
          labelNode = new Node('Label');
          btn.addChild(labelNode);
        }
        labelNode.layer = Layers.Enum.UI_2D;
        // Text starts after icon; keep ≥ UI_TEXT_INSET_MIN from outer edges.
        var labelX = -w / 2 + railPad + iconSize + 6;
        var labelW = Math.max(24, w / 2 - labelX - railPad);
        var labelH = Math.max(16, h - 4);
        labelNode.setPosition(labelX, 0, 0);
        var lut = labelNode.getComponent(UITransform);
        if (!lut) {
          lut = labelNode.addComponent(UITransform);
        }
        lut.setContentSize(labelW, labelH);
        lut.setAnchorPoint(0, 0.5);
        var label = labelNode.getComponent(Label);
        if (!label) {
          label = labelNode.addComponent(Label);
        }
        label.string = labelText;
        label.fontSize = UI_FONT_MIN;
        label.lineHeight = UI_FONT_MIN + 2;
        label.horizontalAlign = Label.HorizontalAlign.LEFT;
        label.verticalAlign = Label.VerticalAlign.CENTER;
        // NONE: never SHRINK; fixed ≥ UI_FONT_MIN (grow box instead).
        label.overflow = Label.Overflow.NONE;
        applyGoldLabel(label, UI_FONT_MIN);
        // Dim disabled slots via label alpha (UIOpacity may be cut in web-desktop).
        label.color = enabled ? rtkColor(RTK14.silverLight, 255) : rtkColor(RTK14.silverLight, 110);
        forwardButtonLabelHits(labelNode);
        labelNode.setSiblingIndex(btn.children.length - 1);
      }

      /**
       * Bottom advice | log tab bar (OpenHexEmpire dark turn/log feel).
       */
      function buildAdviceLogTabBar(parent, initialAdvice) {
        var root = ensureUiNode(parent, 'RtkAdviceBar');
        root.setPosition(STRATEGY_HUD.tabBarX, STRATEGY_HUD.tabBarY, 0);
        ensureSized(root, STRATEGY_HUD.tabBarW, STRATEGY_HUD.tabBarH);
        var darkOk = applyFantasyBox(root, STRATEGY_HUD.tabBarW, STRATEGY_HUD.tabBarH, 'normal', 'TexBg', 0);
        if (!darkOk) {
          var _root$getComponent;
          var g = (_root$getComponent = root.getComponent(Graphics)) != null ? _root$getComponent : root.addComponent(Graphics);
          g.clear();
          g.fillColor = rtkColor(RTK14.boxFillDark, 220);
          g.roundRect(-STRATEGY_HUD.tabBarW / 2, -STRATEGY_HUD.tabBarH / 2, STRATEGY_HUD.tabBarW, STRATEGY_HUD.tabBarH, 10);
          g.fill();
          g.strokeColor = rtkColor(RTK14.silver, 220);
          g.lineWidth = 2;
          g.roundRect(-STRATEGY_HUD.tabBarW / 2, -STRATEGY_HUD.tabBarH / 2, STRATEGY_HUD.tabBarW, STRATEGY_HUD.tabBarH, 10);
          g.stroke();
        } else {
          clearNodeGraphics(root);
        }
        var barPad = resolveUiTextInset(STRATEGY_HUD.tabBarW, STRATEGY_HUD.tabBarH);
        var headerIcon = ensureUiNode(root, 'AdviceHeaderIcon');
        headerIcon.setPosition(-STRATEGY_HUD.tabBarW / 2 + barPad, 0, 0);
        ensureSized(headerIcon, 16, 16);
        applyUiSprite(headerIcon, 'icon_header_books', 16, 16);
        var adviceTab = ensureUiNode(root, 'TabAdvice');
        adviceTab.setPosition(-STRATEGY_HUD.tabBarW / 2 + barPad + 34, STRATEGY_HUD.tabBarH / 2 - 2, 0);
        ensureSized(adviceTab, 54, 16);
        applyFantasyBox(adviceTab, 54, 16, 'select', 'TexBg', 0);
        var adviceTabLabel = ensureLabel(adviceTab, 'Label', '조언', 0, 9);
        applyInkLabel(adviceTabLabel, UI_FONT_MIN);
        applyGuideBoxLabel(adviceTabLabel, 54, 16, {
          padding: resolveUiTextInset(54, 16),
          fontSize: UI_FONT_MIN
        });
        var logTab = ensureUiNode(root, 'TabLog');
        logTab.setPosition(-STRATEGY_HUD.tabBarW / 2 + barPad + 94, STRATEGY_HUD.tabBarH / 2 - 2, 0);
        ensureSized(logTab, 54, 16);
        applyFantasyBox(logTab, 54, 16, 'normal', 'TexBg', 0);
        var logTabLabel = ensureLabel(logTab, 'Label', '로그', 0, 9);
        applyInkLabel(logTabLabel, UI_FONT_MIN);
        applyGuideBoxLabel(logTabLabel, 54, 16, {
          padding: resolveUiTextInset(54, 16),
          fontSize: UI_FONT_MIN
        });
        var bodyLabel = ensureLabel(root, 'AdviceText', initialAdvice, 0, 11);
        applyParchmentLabel(bodyLabel, UI_FONT_BODY);
        // Tabs occupy the left; keep chrome-aware inset from bar edges (LEFT + CENTER).
        applyGuideBoxLabel(bodyLabel, STRATEGY_HUD.tabBarW, STRATEGY_HUD.tabBarH, {
          padding: barPad,
          fontSize: UI_FONT_BODY,
          extraLeft: 120
        });
        bodyLabel.node.setSiblingIndex(root.children.length - 1);
        var current = 'advice';
        var setTab = function setTab(tab) {
          current = tab;
          applyFantasyBox(adviceTab, 54, 16, tab === 'advice' ? 'select' : 'normal', 'TexBg', 0);
          applyFantasyBox(logTab, 54, 16, tab === 'log' ? 'select' : 'normal', 'TexBg', 0);
        };
        return {
          root: root,
          adviceTab: adviceTab,
          logTab: logTab,
          bodyLabel: bodyLabel,
          setTab: setTab,
          getTab: function getTab() {
            return current;
          }
        };
      }

      /** Top-right X close — always inside the panel frame (inset from edges). */
      function ensurePanelCloseButton(parent, panelW, panelH, name) {
        if (name === void 0) {
          name = 'CloseButton';
        }
        var btn = ensureUiNode(parent, name);
        var s = STRATEGY_HUD.closeSize;
        var inset = Math.max(UI_TEXT_INSET_MIN, resolveUiTextInset(panelW, panelH) - 6);
        btn.setPosition(panelW / 2 - s / 2 - inset, panelH / 2 - s / 2 - inset, 0);
        ensureSized(btn, s, s);
        applyFantasyBox(btn, s + 6, s + 6, 'hover', 'CloseFrame', 0);
        if (!applyUiSprite(btn, 'icon_close', s, s, 'CloseIcon', 1)) {
          var _btn$getComponent;
          var g = (_btn$getComponent = btn.getComponent(Graphics)) != null ? _btn$getComponent : btn.addComponent(Graphics);
          g.clear();
          g.fillColor = rtkColor(RTK14.boxFillDark, 230);
          g.circle(0, 0, s / 2);
          g.fill();
          g.strokeColor = rtkColor(RTK14.silver, 255);
          g.lineWidth = 1.5;
          g.circle(0, 0, s / 2);
          g.stroke();
          var xLabel = ensureLabel(btn, 'X', 'X', 0, 12);
          applyGoldLabel(xLabel, 12);
        }
        btn.setSiblingIndex(parent.children.length - 1);
        return btn;
      }

      /** Selected-city context card — one-column flow + X inside top-right. */
      function buildCityContextCard(parent) {
        var root = ensureUiNode(parent, 'CityContextCard');
        root.setPosition(STRATEGY_HUD.cityCardX, STRATEGY_HUD.cityCardY, 0);
        ensureSized(root, STRATEGY_HUD.cityCardW, STRATEGY_HUD.cityCardH);
        root.active = false;
        var boxOk = applyFantasyBox(root, STRATEGY_HUD.cityCardW, STRATEGY_HUD.cityCardH, 'normal', 'TexBg', 0);
        if (!boxOk) {
          var _root$getComponent2;
          var g = (_root$getComponent2 = root.getComponent(Graphics)) != null ? _root$getComponent2 : root.addComponent(Graphics);
          paintParchmentPanel(g, STRATEGY_HUD.cityCardW, STRATEGY_HUD.cityCardH, {
            fillAlpha: 235,
            radius: 12,
            lineWidth: 3
          });
        } else {
          clearNodeGraphics(root);
        }
        var pad = resolveUiTextInset(STRATEGY_HUD.cityCardW, STRATEGY_HUD.cityCardH);
        var innerW = STRATEGY_HUD.cityCardW - pad * 2;
        var colW = Math.floor((innerW - 8) / 2);
        var left = -STRATEGY_HUD.cityCardW / 2 + pad;
        // Header plate: CityName + castle icon share vertical CENTER of CtxHeader.
        var headerH = 36;
        var headerY = STRATEGY_HUD.cityCardH / 2 - 12 - headerH / 2;
        applyFantasyBox(root, STRATEGY_HUD.cityCardW - 16, headerH, 'select', 'CtxHeader', 1);
        var headerNode = root.getChildByName('CtxHeader');
        if (headerNode) {
          headerNode.setPosition(0, headerY, 0);
        }
        var top = headerY - headerH / 2 - 14;
        var lineH = UI_FONT_BODY + 8;
        var headerIcon = ensureUiNode(root, 'CtxHeaderIcon');
        headerIcon.setPosition(left + 2, headerY, 0);
        ensureSized(headerIcon, 20, 20);
        applyUiSprite(headerIcon, 'icon_header_castle', 20, 20);
        var nameLabel = ensureLabel(root, 'CityName', '도시', 0, UI_FONT_TITLE);
        nameLabel.node.setPosition(left + 28, headerY, 0);
        nameLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        nameLabel.verticalAlign = Label.VerticalAlign.CENTER;
        nameLabel.overflow = Label.Overflow.CLAMP;
        applyGoldLabel(nameLabel, UI_FONT_TITLE);
        var nUt = nameLabel.node.getComponent(UITransform);
        if (nUt) {
          nUt.setContentSize(Math.max(1, innerW - 28 - pad), headerH - 8);
          nUt.setAnchorPoint(0, 0.5);
        }
        nameLabel.node.setSiblingIndex(root.children.length - 1);
        headerIcon.setSiblingIndex(root.children.length - 1);
        var ownerLabel = ensureLabel(root, 'CityOwner', '소유 —', 0, UI_FONT_BODY);
        ownerLabel.node.setPosition(left, top, 0);
        ownerLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        ownerLabel.verticalAlign = Label.VerticalAlign.CENTER;
        ownerLabel.overflow = Label.Overflow.CLAMP;
        applyParchmentLabel(ownerLabel, UI_FONT_BODY);
        var oUt = ownerLabel.node.getComponent(UITransform);
        if (oUt) {
          oUt.setContentSize(innerW, lineH);
          oUt.setAnchorPoint(0, 0.5);
        }
        var popLabel = ensureLabel(root, 'CityPop', '인구 0', 0, UI_FONT_BODY);
        popLabel.node.setPosition(left, top - lineH, 0);
        popLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        popLabel.verticalAlign = Label.VerticalAlign.CENTER;
        popLabel.overflow = Label.Overflow.CLAMP;
        applyParchmentLabel(popLabel, UI_FONT_BODY);
        var pUt = popLabel.node.getComponent(UITransform);
        if (pUt) {
          pUt.setContentSize(colW, lineH);
          pUt.setAnchorPoint(0, 0.5);
        }
        var troopsLabel = ensureLabel(root, 'CityTroops', '병력 0', 0, UI_FONT_BODY);
        troopsLabel.node.setPosition(left + colW + 8, top - lineH, 0);
        troopsLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        troopsLabel.verticalAlign = Label.VerticalAlign.CENTER;
        troopsLabel.overflow = Label.Overflow.CLAMP;
        applyParchmentLabel(troopsLabel, UI_FONT_BODY);
        var tUt = troopsLabel.node.getComponent(UITransform);
        if (tUt) {
          tUt.setContentSize(colW, lineH);
          tUt.setAnchorPoint(0, 0.5);
        }
        var goldLabel = ensureLabel(root, 'CityGold', '금고 금 0', 0, UI_FONT_BODY);
        goldLabel.node.setPosition(left, top - lineH * 2, 0);
        goldLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        goldLabel.verticalAlign = Label.VerticalAlign.CENTER;
        goldLabel.overflow = Label.Overflow.CLAMP;
        applyParchmentLabel(goldLabel, UI_FONT_BODY);
        var gUt = goldLabel.node.getComponent(UITransform);
        if (gUt) {
          gUt.setContentSize(colW, lineH);
          gUt.setAnchorPoint(0, 0.5);
        }
        var foodLabel = ensureLabel(root, 'CityFood', '식량 0', 0, UI_FONT_BODY);
        foodLabel.node.setPosition(left + colW + 8, top - lineH * 2, 0);
        foodLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        foodLabel.verticalAlign = Label.VerticalAlign.CENTER;
        foodLabel.overflow = Label.Overflow.CLAMP;
        applyParchmentLabel(foodLabel, UI_FONT_BODY);
        var fUt = foodLabel.node.getComponent(UITransform);
        if (fUt) {
          fUt.setContentSize(colW, lineH);
          fUt.setAnchorPoint(0, 0.5);
        }
        var garrisonLabel = ensureLabel(root, 'CityGarrison', '주둔: —', 0, UI_FONT_BODY);
        garrisonLabel.node.setPosition(left, top - lineH * 3.2, 0);
        garrisonLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        garrisonLabel.verticalAlign = Label.VerticalAlign.CENTER;
        garrisonLabel.overflow = Label.Overflow.CLAMP;
        applyParchmentLabel(garrisonLabel, UI_FONT_BODY);
        var gaUt = garrisonLabel.node.getComponent(UITransform);
        if (gaUt) {
          gaUt.setContentSize(innerW, lineH + 6);
          gaUt.setAnchorPoint(0, 0.5);
        }
        var helpLabel = ensureLabel(root, 'CityHelp', '', 0, UI_FONT_BODY);
        helpLabel.node.setPosition(left, -STRATEGY_HUD.cityCardH / 2 + pad + STRATEGY_HUD.cityActionH + 36, 0);
        helpLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        helpLabel.verticalAlign = Label.VerticalAlign.CENTER;
        helpLabel.overflow = Label.Overflow.CLAMP;
        applyGoldLabel(helpLabel, UI_FONT_BODY);
        var hUt = helpLabel.node.getComponent(UITransform);
        if (hUt) {
          hUt.setContentSize(innerW, lineH + 4);
          hUt.setAnchorPoint(0, 0.5);
        }
        var actionRoot = ensureUiNode(root, 'CtxActionRow');
        actionRoot.setPosition(0, -STRATEGY_HUD.cityCardH / 2 + pad + 14, 0);
        ensureSized(actionRoot, innerW, STRATEGY_HUD.cityActionH + 4);
        actionRoot.setSiblingIndex(root.children.length - 1);
        var ownedActionButtons = [];
        var enterW = Math.max(1, STRATEGY_HUD.cityCardW - pad * 2);
        var enterBtn = ensurePanelButton(actionRoot, 'CtxAct_enter', '도시 진입(내정)', 0, enterW, STRATEGY_HUD.cityActionH);
        styleMenuSlatButton(enterBtn, '도시 진입(내정)', enterW, STRATEGY_HUD.cityActionH, true);
        enterBtn.active = false;
        ownedActionButtons.push(enterBtn);
        var foreignDefs = [{
          id: 'march',
          label: '전행'
        }, {
          id: 'diplomacy',
          label: '외교'
        }, {
          id: 'recruit',
          label: '인재영입'
        }, {
          id: 'info',
          label: '정보'
        }];
        var foreignActionButtons = [];
        var foreignW = Math.floor((STRATEGY_HUD.cityCardW - pad * 2 - STRATEGY_HUD.cityActionGap * 3) / 4);
        foreignDefs.forEach(function (def, i) {
          var btn = ensurePanelButton(actionRoot, "CtxAct_" + def.id, def.label, 0, foreignW, STRATEGY_HUD.cityActionH);
          styleMenuSlatButton(btn, def.label, foreignW, STRATEGY_HUD.cityActionH, false);
          var x = -STRATEGY_HUD.cityCardW / 2 + pad + foreignW / 2 + i * (foreignW + STRATEGY_HUD.cityActionGap);
          btn.setPosition(x, 0, 0);
          btn.active = false;
          foreignActionButtons.push(btn);
        });
        var closeButton = ensurePanelCloseButton(root, STRATEGY_HUD.cityCardW, STRATEGY_HUD.cityCardH);
        // Keep actions + close above parchment / frame sprites for reliable HIT.
        actionRoot.setSiblingIndex(root.children.length - 1);
        closeButton.setSiblingIndex(root.children.length - 1);
        return {
          root: root,
          nameLabel: nameLabel,
          ownerLabel: ownerLabel,
          popLabel: popLabel,
          troopsLabel: troopsLabel,
          goldLabel: goldLabel,
          foodLabel: foodLabel,
          garrisonLabel: garrisonLabel,
          helpLabel: helpLabel,
          closeButton: closeButton,
          actionRoot: actionRoot,
          ownedActionButtons: ownedActionButtons,
          foreignActionButtons: foreignActionButtons
        };
      }

      /** Show owned or foreign command buttons inside the context card (rail stays separate). */
      function refreshCityContextActions(card, mode, labels) {
        var _labels$enter, _labels$march, _labels$diplomacy, _labels$recruit, _labels$info;
        if (!card) {
          return;
        }
        var showOwned = mode === 'owned';
        var showForeign = mode === 'foreign';
        card.actionRoot.active = mode !== 'none';
        var ctxPad = resolveUiTextInset(STRATEGY_HUD.cityCardW, STRATEGY_HUD.cityCardH);
        var enterLabel = (_labels$enter = labels == null ? void 0 : labels.enter) != null ? _labels$enter : '도시 진입(내정)';
        var enterW = Math.max(1, STRATEGY_HUD.cityCardW - ctxPad * 2);
        card.ownedActionButtons.forEach(function (btn) {
          btn.active = showOwned;
          if (showOwned) {
            styleMenuSlatButton(btn, enterLabel, enterW, STRATEGY_HUD.cityActionH, true);
            btn.setPosition(0, 0, 0);
          }
        });
        var foreignLabels = [(_labels$march = labels == null ? void 0 : labels.march) != null ? _labels$march : '전행', (_labels$diplomacy = labels == null ? void 0 : labels.diplomacy) != null ? _labels$diplomacy : '외교', (_labels$recruit = labels == null ? void 0 : labels.recruit) != null ? _labels$recruit : '인재영입', (_labels$info = labels == null ? void 0 : labels.info) != null ? _labels$info : '정보'];
        var foreignW = Math.floor((STRATEGY_HUD.cityCardW - ctxPad * 2 - STRATEGY_HUD.cityActionGap * 3) / 4);
        card.foreignActionButtons.forEach(function (btn, i) {
          var _foreignLabels$i;
          btn.active = showForeign;
          if (!showForeign) {
            return;
          }
          var text = (_foreignLabels$i = foreignLabels[i]) != null ? _foreignLabels$i : btn.name;
          styleMenuSlatButton(btn, text, foreignW, STRATEGY_HUD.cityActionH, i === 0);
          var x = -STRATEGY_HUD.cityCardW / 2 + ctxPad + foreignW / 2 + i * (foreignW + STRATEGY_HUD.cityActionGap);
          btn.setPosition(x, 0, 0);
        });

        // Re-raise after style sprites so HIT stays on buttons.
        card.actionRoot.setSiblingIndex(card.root.children.length - 1);
        card.closeButton.setSiblingIndex(card.root.children.length - 1);
      }
      function refreshCityContextCard(card, info, opts) {
        var _info$gold, _info$food, _info$garrison, _info$help;
        if (!card) {
          return;
        }
        if (!info) {
          card.root.active = false;
          return;
        }
        card.nameLabel.string = info.name;
        card.ownerLabel.string = "\uC18C\uC720 " + info.owner;
        card.popLabel.string = "\uC778\uAD6C " + info.population.toLocaleString('ko-KR');
        card.troopsLabel.string = "\uBCD1\uB825 " + info.troops.toLocaleString('ko-KR');
        card.goldLabel.string = "\uAE08\uACE0 \uAE08 " + ((_info$gold = info.gold) != null ? _info$gold : 0).toLocaleString('ko-KR');
        card.foodLabel.string = "\uC2DD\uB7C9 " + ((_info$food = info.food) != null ? _info$food : 0).toLocaleString('ko-KR');
        card.garrisonLabel.string = "\uC8FC\uB454 \uBB34\uC7A5: " + ((_info$garrison = info.garrison) != null ? _info$garrison : '—');
        card.helpLabel.string = (_info$help = info.help) != null ? _info$help : '';
        // Visibility owned by UiExclusivePresenter unless caller opts in.
        if ((opts == null ? void 0 : opts.activate) !== false) {
          var _opts$activate;
          card.root.active = (_opts$activate = opts == null ? void 0 : opts.activate) != null ? _opts$activate : true;
        }
      }

      /** Detail stub / advice-expand parchment — right-center safe zone, X inside. */
      function buildStubOverlayPanel(parent, nodeName) {
        if (nodeName === void 0) {
          nodeName = 'StubOverlay';
        }
        var root = ensureUiNode(parent, nodeName);
        root.setPosition(STRATEGY_HUD.stubX, STRATEGY_HUD.stubY, 0);
        var stubW = STRATEGY_HUD.stubW;
        var stubH = STRATEGY_HUD.stubH;
        ensureSized(root, stubW, stubH);
        root.active = false;
        applyFantasyBox(root, stubW, stubH, 'normal', 'TexBg', 0);
        applyFantasyBox(root, stubW - 24, 32, 'select', 'StubHeader', 1);
        var stubHeader = root.getChildByName('StubHeader');
        if (stubHeader) {
          stubHeader.setPosition(0, stubH / 2 - 20, 0);
        }
        var books = ensureUiNode(root, 'StubHeaderIcon');
        var stubPad0 = resolveUiTextInset(stubW, stubH);
        books.setPosition(-stubW / 2 + stubPad0 + 4, stubH / 2 - 20, 0);
        ensureSized(books, 20, 20);
        applyUiSprite(books, 'icon_header_books', 20, 20);
        var titleLabel = ensureLabel(root, 'StubTitle', '안내', 0, 18);
        applyGoldLabel(titleLabel, 18);
        applyGuideBoxLabel(titleLabel, stubW, 36, {
          padding: stubPad0,
          fontSize: 18,
          centerY: stubH / 2 - 20,
          extraLeft: 36
        });
        var bodyLabel = ensureLabel(root, 'StubBody', '', 0, 13);
        bodyLabel.overflow = Label.Overflow.CLAMP;
        applyInkLabel(bodyLabel, UI_FONT_BODY);
        applyGuideBoxLabel(bodyLabel, stubW, stubH - 56, {
          padding: stubPad0,
          fontSize: UI_FONT_BODY,
          centerY: -8
        });
        var closeButton = ensurePanelCloseButton(root, stubW, stubH);
        var applyStubChrome = function applyStubChrome(w, h) {
          stubW = w;
          stubH = h;
          var stubPad = resolveUiTextInset(w, h);
          ensureSized(root, w, h);
          applyFantasyBox(root, w, h, 'normal', 'TexBg', 0);
          applyFantasyBox(root, w - 24, 32, 'select', 'StubHeader', 1);
          var header = root.getChildByName('StubHeader');
          if (header) {
            header.setPosition(0, h / 2 - 20, 0);
          }
          books.setPosition(-w / 2 + stubPad + 4, h / 2 - 20, 0);
          applyGuideBoxLabel(titleLabel, w, 36, {
            padding: stubPad,
            fontSize: 18,
            centerY: h / 2 - 20,
            extraLeft: 36
          });
          applyGuideBoxLabel(bodyLabel, w, h - 56, {
            padding: stubPad,
            fontSize: UI_FONT_BODY,
            centerY: -8
          });
          // Reposition existing close node (same name) so click bindings stay valid.
          closeButton = ensurePanelCloseButton(root, w, h);
        };
        var setContent = function setContent(title, body) {
          titleLabel.string = title;
          bodyLabel.string = body;
          // Short text → smaller of the 10 size tiers; long text grows up to XXL.
          var tier = selectInfoBoxTier(title + "\n" + body, 13, UI_TEXT_INSET);
          applyStubChrome(tier.w, tier.h);
        };
        var show = function show() {
          root.active = true;
          root.setSiblingIndex(parent.children.length - 1);
        };
        var hide = function hide() {
          root.active = false;
        };
        return {
          root: root,
          titleLabel: titleLabel,
          bodyLabel: bodyLabel,
          closeButton: closeButton,
          setContent: setContent,
          show: show,
          hide: hide
        };
      }

      /**
       * Bottom-right minimap: land / sea / own via Graphics (VibeWars / BosWars layout).
       */
      function buildMinimapHud(parent) {
        var _paintNode$getCompone;
        var root = ensureUiNode(parent, 'StrategyMinimap');
        root.setPosition(STRATEGY_HUD.minimapX, STRATEGY_HUD.minimapY, 0);
        ensureSized(root, STRATEGY_HUD.minimapW, STRATEGY_HUD.minimapH);
        applyFantasyBox(root, STRATEGY_HUD.minimapW, STRATEGY_HUD.minimapH, 'normal', 'Frame', 0);
        var paintNode = ensureUiNode(root, 'MinimapPaint');
        paintNode.setPosition(0, 0, 0);
        ensureSized(paintNode, STRATEGY_HUD.minimapW - 16, STRATEGY_HUD.minimapH - 16);
        var paint = (_paintNode$getCompone = paintNode.getComponent(Graphics)) != null ? _paintNode$getCompone : paintNode.addComponent(Graphics);
        var miniPad = resolveUiTextInset(STRATEGY_HUD.minimapW, STRATEGY_HUD.minimapH);
        var title = ensureLabel(root, 'MiniTitle', '전황', 0, 9);
        title.node.setPosition(0, STRATEGY_HUD.minimapH / 2 - miniPad, 0);
        title.horizontalAlign = Label.HorizontalAlign.CENTER;
        title.verticalAlign = Label.VerticalAlign.CENTER;
        title.overflow = Label.Overflow.CLAMP;
        applyGoldLabel(title, UI_FONT_MIN);
        var titleUt = title.node.getComponent(UITransform);
        if (titleUt) {
          titleUt.setContentSize(STRATEGY_HUD.minimapW - miniPad * 2, 14);
          titleUt.setAnchorPoint(0.5, 0.5);
        }
        var help = ensureLabel(root, 'MiniHelp', '녹=아군', 0, 8);
        help.node.setPosition(0, -STRATEGY_HUD.minimapH / 2 + miniPad, 0);
        help.horizontalAlign = Label.HorizontalAlign.CENTER;
        help.verticalAlign = Label.VerticalAlign.CENTER;
        help.overflow = Label.Overflow.CLAMP;
        applyParchmentLabel(help, UI_FONT_MIN);
        var helpUt = help.node.getComponent(UITransform);
        if (helpUt) {
          helpUt.setContentSize(STRATEGY_HUD.minimapW - miniPad * 2, 12);
          helpUt.setAnchorPoint(0.5, 0.5);
        }
        var refresh = function refresh(map, ownHexes, _viewCenter) {
          paint.clear();
          var pad = Math.max(UI_TEXT_INSET_MIN, miniPad);
          var iw = STRATEGY_HUD.minimapW - pad * 2;
          var ih = STRATEGY_HUD.minimapH - pad * 2 - 8;
          // Bounds from land+sea
          var minX = Infinity;
          var maxX = -Infinity;
          var minY = Infinity;
          var maxY = -Infinity;
          var sample = function sample(hexes, step) {
            for (var i = 0; i < hexes.length; i += step) {
              var p = hexToPixel(hexes[i], 1);
              if (p.x < minX) minX = p.x;
              if (p.x > maxX) maxX = p.x;
              if (p.y < minY) minY = p.y;
              if (p.y > maxY) maxY = p.y;
            }
          };
          var seaStep = Math.max(1, Math.floor(map.seaHexes.length / 800));
          var landStep = Math.max(1, Math.floor(map.landHexes.length / 900));
          sample(map.seaHexes, seaStep);
          sample(map.landHexes, landStep);
          if (!Number.isFinite(minX) || maxX <= minX || maxY <= minY) {
            return;
          }
          var spanX = maxX - minX || 1;
          var spanY = maxY - minY || 1;
          var scale = Math.min(iw / spanX, ih / spanY) * 0.92;
          var ox = -((minX + maxX) / 2) * scale;
          var oy = -((minY + maxY) / 2) * scale;
          var dot = Math.max(1.2, Math.min(2.8, scale * 1.1));
          var plot = function plot(hexes, step, color) {
            paint.fillColor = color;
            for (var i = 0; i < hexes.length; i += step) {
              var p = hexToPixel(hexes[i], 1);
              var x = p.x * scale + ox;
              var y = p.y * scale + oy;
              paint.rect(x - dot / 2, y - dot / 2, dot, dot);
              paint.fill();
            }
          };

          // Sea → land → own (draw order)
          plot(map.seaHexes, seaStep, new Color(32, 72, 88, 220));
          plot(map.landHexes, landStep, new Color(110, 92, 58, 230));
          var ownStep = Math.max(1, Math.floor(ownHexes.length / 200) || 1);
          plot(ownHexes, ownStep, new Color(46, 200, 110, 255));
        };
        return {
          root: root,
          paint: paint,
          refresh: refresh
        };
      }

      /**
       * Hit-test a nested UI node in canvas-local coords by summing positions
       * up to (but not including) Canvas.
       */
      function pointHitsNested(node, local) {
        if (!node || !node.active || !node.activeInHierarchy) {
          return false;
        }
        var ut = node.getComponent(UITransform);
        if (!ut) {
          return false;
        }
        var ax = 0;
        var ay = 0;
        var cur = node;
        while (cur && cur.name !== 'Canvas') {
          ax += cur.position.x;
          ay += cur.position.y;
          cur = cur.parent;
        }
        var w = ut.contentSize.width;
        var h = ut.contentSize.height;
        var left = ax - w * ut.anchorX;
        var right = left + w;
        var bottom = ay - h * ut.anchorY;
        var top = bottom + h;
        return local.x >= left && local.x <= right && local.y >= bottom && local.y <= top;
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/TerrainLayer.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './HexGrid.ts', './SilhouetteProvider.ts', './TerrainMove.ts'], function (exports) {
  var _createForOfIteratorHelperLoose, cclegacy, hexKey, hexNeighbors, axialToOffset, terrainMoveCost, terrainBlocksTravel, terrainIsOwnable;
  return {
    setters: [function (module) {
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
    }, function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      hexKey = module.hexKey;
      hexNeighbors = module.hexNeighbors;
    }, function (module) {
      axialToOffset = module.axialToOffset;
    }, function (module) {
      terrainMoveCost = module.terrainMoveCost;
      terrainBlocksTravel = module.terrainBlocksTravel;
      terrainIsOwnable = module.terrainIsOwnable;
    }],
    execute: function () {
      exports({
        buildTerrainLayer: buildTerrainLayer,
        isPassableTerrain: isPassableTerrain
      });
      cclegacy._RF.push({}, "bab0elWWBBNGaXinvFdN8Ve", "TerrainLayer", undefined);
      /**
       * Ridge-shaped mountain belts (narrow ry/rx → continuous chains with valley gaps).
       * Valley carve pass later opens 1–2 hex chokepoints for roads.
       */
      var WORLD_TERRAIN_BLOBS = [
      // Rockies / Andes — long N–S ridges
      {
        kind: 'mountain',
        cx: 16,
        cy: 24,
        rx: 2.2,
        ry: 11
      }, {
        kind: 'mountain',
        cx: 18,
        cy: 28,
        rx: 1.8,
        ry: 6
      }, {
        kind: 'mountain',
        cx: 28,
        cy: 48,
        rx: 2.0,
        ry: 13
      },
      // Alps / Caucasus / Urals
      {
        kind: 'mountain',
        cx: 58,
        cy: 16,
        rx: 7,
        ry: 1.8
      }, {
        kind: 'mountain',
        cx: 78,
        cy: 20,
        rx: 5,
        ry: 2.2
      }, {
        kind: 'mountain',
        cx: 72,
        cy: 12,
        rx: 1.6,
        ry: 8
      },
      // Himalayas / Tibet / Tian Shan — E–W wall with carved passes
      {
        kind: 'mountain',
        cx: 94,
        cy: 30,
        rx: 11,
        ry: 2.4
      }, {
        kind: 'mountain',
        cx: 100,
        cy: 26,
        rx: 7,
        ry: 2.8
      }, {
        kind: 'mountain',
        cx: 106,
        cy: 28,
        rx: 4,
        ry: 2.0
      },
      // Japanese Alps / Korea ridge
      {
        kind: 'mountain',
        cx: 127,
        cy: 24,
        rx: 1.4,
        ry: 7
      }, {
        kind: 'mountain',
        cx: 120,
        cy: 22,
        rx: 1.1,
        ry: 4.5
      },
      // Deserts
      {
        kind: 'desert',
        cx: 58,
        cy: 32,
        rx: 12,
        ry: 6
      }, {
        kind: 'desert',
        cx: 76,
        cy: 30,
        rx: 7,
        ry: 4
      }, {
        kind: 'desert',
        cx: 100,
        cy: 22,
        rx: 7,
        ry: 3.5
      }, {
        kind: 'desert',
        cx: 18,
        cy: 32,
        rx: 5,
        ry: 3
      }, {
        kind: 'desert',
        cx: 120,
        cy: 54,
        rx: 6,
        ry: 3
      }];
      var EAST_ASIA_TERRAIN_BLOBS = [{
        kind: 'mountain',
        cx: 36,
        cy: 24,
        rx: 9,
        ry: 2.2
      }, {
        kind: 'mountain',
        cx: 50,
        cy: 20,
        rx: 6,
        ry: 2.0
      }, {
        kind: 'mountain',
        cx: 70,
        cy: 22,
        rx: 1.6,
        ry: 7
      }, {
        kind: 'desert',
        cx: 34,
        cy: 18,
        rx: 7,
        ry: 4
      }, {
        kind: 'desert',
        cx: 20,
        cy: 34,
        rx: 5,
        ry: 3
      }];
      function buildTerrainLayer(land, landZone, scope, cols, rows, rng) {
        var blobs = scope === 'world' ? WORLD_TERRAIN_BLOBS : EAST_ASIA_TERRAIN_BLOBS;
        var refCols = scope === 'world' ? 140 : 84;
        var refRows = scope === 'world' ? 72 : 56;
        var sx = cols / refCols;
        var sy = rows / refRows;
        var terrain = new Map();
        var moveCost = new Map();
        for (var _iterator = _createForOfIteratorHelperLoose(land), _step; !(_step = _iterator()).done;) {
          var h = _step.value;
          var _axialToOffset = axialToOffset(h),
            col = _axialToOffset.col,
            row = _axialToOffset.row;
          var kind = pickTerrain(col, row, blobs, sx, sy);
          // Sparse desert speckles only (avoid random isolated mountain dots).
          if (kind === 'plain' && rng.nextInt(0, 99) < 2) {
            kind = 'desert';
          }
          var k = hexKey(h);
          terrain.set(k, kind);
        }

        // Carve narrow valley passes through thick ridges → chokepoints for roads.
        carveValleyPasses(land, terrain, rng, scope === 'world' ? 14 : 8);
        var mountainHexes = [];
        var desertHexes = [];
        var plainHexes = [];
        var ownableHexes = [];
        for (var _iterator2 = _createForOfIteratorHelperLoose(land), _step2; !(_step2 = _iterator2()).done;) {
          var _terrain$get;
          var _h = _step2.value;
          var _k = hexKey(_h);
          var _kind = (_terrain$get = terrain.get(_k)) != null ? _terrain$get : 'plain';
          moveCost.set(_k, terrainMoveCost(_kind));
          if (_kind === 'mountain') {
            mountainHexes.push(_h);
          } else if (_kind === 'desert') {
            desertHexes.push(_h);
          } else {
            plainHexes.push(_h);
          }
          if (terrainIsOwnable(_kind)) {
            ownableHexes.push(_h);
          }
        }
        var mountainRidges = floodMountainRidges(mountainHexes);
        return {
          terrain: terrain,
          moveCost: moveCost,
          mountainHexes: mountainHexes,
          desertHexes: desertHexes,
          plainHexes: plainHexes,
          ownableHexes: ownableHexes,
          mountainRidges: mountainRidges
        };
      }

      /**
       * Open 1-hex-wide corridors through mountain walls at regular intervals
       * so roads snake through valleys instead of crossing peaks.
       */
      function carveValleyPasses(land, terrain, rng, passCount) {
        var mountains = land.filter(function (h) {
          return terrain.get(hexKey(h)) === 'mountain';
        });
        if (mountains.length === 0) {
          return;
        }
        // Candidate: mountain with ≥2 mountain neighbors (ridge interior) and a passable neighbor.
        var candidates = mountains.filter(function (h) {
          var ns = hexNeighbors(h);
          var mtn = 0;
          var open = 0;
          for (var _iterator3 = _createForOfIteratorHelperLoose(ns), _step3; !(_step3 = _iterator3()).done;) {
            var n = _step3.value;
            var k = hexKey(n);
            var t = terrain.get(k);
            if (t === 'mountain') {
              mtn += 1;
            } else if (t === 'plain' || t === 'desert') {
              open += 1;
            }
          }
          return mtn >= 2 && open >= 1;
        });
        shuffle(candidates, rng);
        var carved = 0;
        for (var _iterator4 = _createForOfIteratorHelperLoose(candidates), _step4; !(_step4 = _iterator4()).done;) {
          var h = _step4.value;
          if (carved >= passCount) {
            break;
          }
          for (var _iterator5 = _createForOfIteratorHelperLoose(hexNeighbors(h)), _step5; !(_step5 = _iterator5()).done;) {
            var n = _step5.value;
            if (terrain.get(hexKey(n)) === 'plain') {
              var nn = hexNeighbors(n);
              for (var _iterator6 = _createForOfIteratorHelperLoose(nn), _step6; !(_step6 = _iterator6()).done;) {
                var m = _step6.value;
                if (hexKey(m) !== hexKey(h) && terrain.get(hexKey(m)) === 'plain') ;
              }
            }
          }
          // Density gate: only carve every ~N candidates by RNG.
          if (rng.nextInt(0, 4) !== 0) {
            continue;
          }
          terrain.set(hexKey(h), 'plain');
          // Widen to a short 2-hex corridor along one axis for playable valley floor.
          var ns = hexNeighbors(h).filter(function (n) {
            return terrain.get(hexKey(n)) === 'mountain';
          });
          if (ns.length > 0) {
            var pick = ns[rng.nextInt(0, ns.length - 1)];
            terrain.set(hexKey(pick), 'plain');
          }
          carved += 1;
        }
      }
      function floodMountainRidges(mountains) {
        var set = new Set(mountains.map(hexKey));
        var seen = new Set();
        var ridges = [];
        for (var _iterator7 = _createForOfIteratorHelperLoose(mountains), _step7; !(_step7 = _iterator7()).done;) {
          var start = _step7.value;
          var sk = hexKey(start);
          if (seen.has(sk)) {
            continue;
          }
          var ridge = [];
          var q = [start];
          seen.add(sk);
          while (q.length > 0) {
            var cur = q.shift();
            ridge.push(cur);
            for (var _iterator8 = _createForOfIteratorHelperLoose(hexNeighbors(cur)), _step8; !(_step8 = _iterator8()).done;) {
              var n = _step8.value;
              var k = hexKey(n);
              if (!set.has(k) || seen.has(k)) {
                continue;
              }
              seen.add(k);
              q.push(n);
            }
          }
          ridges.push(ridge);
        }
        ridges.sort(function (a, b) {
          return b.length - a.length;
        });
        return ridges;
      }
      function shuffle(arr, rng) {
        for (var i = arr.length - 1; i > 0; i -= 1) {
          var j = rng.nextInt(0, i);
          var tmp = arr[i];
          arr[i] = arr[j];
          arr[j] = tmp;
        }
      }
      function pickTerrain(col, row, blobs, sx, sy) {
        var bestMountain = Number.POSITIVE_INFINITY;
        var bestDesert = Number.POSITIVE_INFINITY;
        for (var _iterator9 = _createForOfIteratorHelperLoose(blobs), _step9; !(_step9 = _iterator9()).done;) {
          var _b$edge;
          var b = _step9.value;
          var rx = Math.max(0.4, b.rx * sx);
          var ry = Math.max(0.4, b.ry * sy);
          var nx = (col - b.cx * sx) / rx;
          var ny = (row - b.cy * sy) / ry;
          var score = nx * nx + ny * ny;
          var edge = (_b$edge = b.edge) != null ? _b$edge : 1;
          if (score <= edge) {
            if (b.kind === 'mountain') {
              bestMountain = Math.min(bestMountain, score);
            } else {
              bestDesert = Math.min(bestDesert, score);
            }
          }
        }
        // Mountains win ties (blocking ridges).
        if (Number.isFinite(bestMountain) && bestMountain <= bestDesert) {
          return 'mountain';
        }
        if (Number.isFinite(bestDesert)) {
          return 'desert';
        }
        return 'plain';
      }
      function isPassableTerrain(kind) {
        if (!kind) {
          return false;
        }
        return !terrainBlocksTravel(kind);
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/TerrainMove.ts", ['cc'], function (exports) {
  var cclegacy;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
    }],
    execute: function () {
      exports({
        terrainBlocksTravel: terrainBlocksTravel,
        terrainIsOwnable: terrainIsOwnable,
        terrainMoveCost: terrainMoveCost
      });
      cclegacy._RF.push({}, "d9707VEBgdL3rSPfQ/0GlTp", "TerrainMove", undefined);
      /**
       * Hex move-cost rules for world map terrain.
       * Desert is passable but costs +1 turn vs plain (moveCost 2).
       * Mountain blocks travel entirely.
       */
      /** Base move cost on plain land (1 turn). */
      var PLAIN_MOVE_COST = exports('PLAIN_MOVE_COST', 1);
      /** Desert surcharge on top of plain. */
      var DESERT_EXTRA_TURN = exports('DESERT_EXTRA_TURN', 1);
      function terrainMoveCost(kind) {
        switch (kind) {
          case 'plain':
            return PLAIN_MOVE_COST;
          case 'desert':
            return PLAIN_MOVE_COST + DESERT_EXTRA_TURN;
          case 'mountain':
            return Number.POSITIVE_INFINITY;
          default:
            return PLAIN_MOVE_COST;
        }
      }
      function terrainBlocksTravel(kind) {
        return !Number.isFinite(terrainMoveCost(kind));
      }
      function terrainIsOwnable(kind) {
        // Cities may claim plain/desert; mountains stay wilderness.
        return kind === 'plain' || kind === 'desert';
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/TurnEngine.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './SeededRng.ts', './BalanceConfig.ts', './JsonRepository.ts', './Captive.ts', './Domestic.ts', './Economy.ts', './Loyalty.ts', './MapEncounter.ts', './Recruit.ts', './Search.ts', './Victory.ts'], function (exports) {
  var _createForOfIteratorHelperLoose, _asyncToGenerator, _regeneratorRuntime, cclegacy, SeededRng, loadBalance, loadJson, Captive, Domestic, Economy, Loyalty, MapEncounter, Recruit, Search, evaluateUnifyEnd;
  return {
    setters: [function (module) {
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
      _asyncToGenerator = module.asyncToGenerator;
      _regeneratorRuntime = module.regeneratorRuntime;
    }, function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      SeededRng = module.SeededRng;
    }, function (module) {
      loadBalance = module.loadBalance;
    }, function (module) {
      loadJson = module.loadJson;
    }, function (module) {
      Captive = module.Captive;
    }, function (module) {
      Domestic = module.Domestic;
    }, function (module) {
      Economy = module.Economy;
    }, function (module) {
      Loyalty = module.Loyalty;
    }, function (module) {
      MapEncounter = module.MapEncounter;
    }, function (module) {
      Recruit = module.Recruit;
    }, function (module) {
      Search = module.Search;
    }, function (module) {
      evaluateUnifyEnd = module.evaluateUnifyEnd;
    }],
    execute: function () {
      cclegacy._RF.push({}, "4c805ysPWJJnKIlbqtaH1zt", "TurnEngine", undefined);
      /**
       * Turn loop: plan → execute (domestic→diplomacy→move→battle) → settle → endTurn.
       */
      var TurnEngine = exports('TurnEngine', /*#__PURE__*/function () {
        function TurnEngine() {
          this.queues = new Map();
          this.rules = null;
          this.balance = null;
          this.lastLog = null;
          this.recruitFactionsThisTurn = new Set();
          this.defeatCodesThisTurn = new Set();
          this.mapEncounter = new MapEncounter();
          this.saveManager = null;
          this.autosaveEnabled = true;
          /** Used by victory.mode=unify for 패배 (player wiped). Optional. */
          this.playerFactionId = null;
        }
        var _proto = TurnEngine.prototype;
        _proto.ensureRules = /*#__PURE__*/function () {
          var _ensureRules = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee() {
            return _regeneratorRuntime().wrap(function _callee$(_context) {
              while (1) switch (_context.prev = _context.next) {
                case 0:
                  if (this.rules) {
                    _context.next = 4;
                    break;
                  }
                  _context.next = 3;
                  return loadJson('turn_rules.json');
                case 3:
                  this.rules = _context.sent;
                case 4:
                  if (this.balance) {
                    _context.next = 8;
                    break;
                  }
                  _context.next = 7;
                  return loadBalance();
                case 7:
                  this.balance = _context.sent;
                case 8:
                  _context.next = 10;
                  return this.mapEncounter.ensureUnitTypes();
                case 10:
                  if (!this.saveManager) {
                    _context.next = 13;
                    break;
                  }
                  _context.next = 13;
                  return this.saveManager.ensureConfig();
                case 13:
                  return _context.abrupt("return", this.rules);
                case 14:
                case "end":
                  return _context.stop();
              }
            }, _callee, this);
          }));
          function ensureRules() {
            return _ensureRules.apply(this, arguments);
          }
          return ensureRules;
        }();
        _proto.setSaveManager = function setSaveManager(manager) {
          this.saveManager = manager;
        };
        _proto.setAutosaveEnabled = function setAutosaveEnabled(enabled) {
          this.autosaveEnabled = enabled;
        };
        _proto.setRules = function setRules(rules) {
          this.rules = rules;
        };
        _proto.setBalance = function setBalance(balance) {
          this.balance = balance;
        };
        _proto.plan = function plan(state, factionId, commands) {
          var _this$rules$commandTy, _this$rules;
          var allowed = new Set((_this$rules$commandTy = (_this$rules = this.rules) == null ? void 0 : _this$rules.commandTypes) != null ? _this$rules$commandTy : []);
          var cleaned = commands.filter(function (cmd) {
            if (cmd.factionId !== factionId) {
              return false;
            }
            if (allowed.size > 0 && !allowed.has(cmd.type)) {
              return false;
            }
            return true;
          });
          this.queues.set(factionId, cleaned);
        };
        _proto.clearPlans = function clearPlans() {
          this.queues.clear();
        };
        _proto.getPlanned = function getPlanned(factionId) {
          var _this$queues$get;
          return ((_this$queues$get = this.queues.get(factionId)) != null ? _this$queues$get : []).slice();
        };
        _proto.execute = function execute(state) {
          var _this = this;
          var rules = this.requireRules();
          var balance = this.requireBalance();
          var rng = new SeededRng(state.rngSeed + state.turn * 997);
          this.recruitFactionsThisTurn.clear();
          var all = this.collectCommandsInFactionOrder(state);
          var results = [];
          var _loop = function _loop() {
            var phase = _step.value;
            var phaseCommands = all.filter(function (cmd) {
              return _this.commandBelongsToPhase(cmd.type, phase, rules);
            });
            for (var _iterator2 = _createForOfIteratorHelperLoose(phaseCommands), _step2; !(_step2 = _iterator2()).done;) {
              var cmd = _step2.value;
              try {
                results.push(_this.executeOne(state, cmd, rules, balance, phase, rng));
              } catch (err) {
                results.push({
                  command: cmd,
                  ok: false,
                  message: "command cancelled: " + String(err)
                });
              }
            }
          };
          for (var _iterator = _createForOfIteratorHelperLoose(rules.phases), _step; !(_step = _iterator()).done;) {
            _loop();
          }
          return results;
        };
        _proto.settle = function settle(state) {
          var rules = this.requireRules();
          var balance = this.requireBalance();
          var breakdown = Economy.settle(state, balance, rules);
          var recoveryNotes = MapEncounter.applyCityRecovery(state, balance);
          var loyaltyNotes = Loyalty.applyTurn(state, balance, this.defeatCodesThisTurn);
          this.defeatCodesThisTurn.clear();
          return [].concat(breakdown.notes, recoveryNotes, ["loyalty updated for " + loyaltyNotes.length + " generals"]);
        }

        /** Battle step will call this when defeats are resolved. */;
        _proto.markDefeat = function markDefeat(generalCode) {
          this.defeatCodesThisTurn.add(generalCode);
        };
        _proto.setPlayerFactionId = function setPlayerFactionId(factionId) {
          this.playerFactionId = factionId;
        }

        /**
         * Advance turn counter then evaluate ending.
         * - victory.mode `"none"` → always `'진행'` (default; integration 50-turn runs).
         * - victory.mode `"unify"` → 통일 시 `'승리'`, playerFaction 도시 0이면 `'패배'`.
         */;
        _proto.endTurn = function endTurn(state) {
          state.turn += 1;
          if (this.autosaveEnabled && this.saveManager) {
            this.saveManager.save(state, state.scenarioId);
          }
          var rules = this.requireRules();
          var mode = rules.victory.mode;
          if (mode === 'none') {
            return '진행';
          }
          if (mode === 'unify') {
            return evaluateUnifyEnd(state, this.playerFactionId);
          }
          console.warn("[TurnEngine] victory.mode=\"" + mode + "\" is unknown; returning \uC9C4\uD589");
          return '진행';
        };
        _proto.runTurn = /*#__PURE__*/function () {
          var _runTurn = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee2(state, plans) {
            var _i, _Object$entries, _Object$entries$_i, factionId, commands, results, settleNotes, endResult;
            return _regeneratorRuntime().wrap(function _callee2$(_context2) {
              while (1) switch (_context2.prev = _context2.next) {
                case 0:
                  _context2.next = 2;
                  return this.ensureRules();
                case 2:
                  this.clearPlans();
                  for (_i = 0, _Object$entries = Object.entries(plans); _i < _Object$entries.length; _i++) {
                    _Object$entries$_i = _Object$entries[_i], factionId = _Object$entries$_i[0], commands = _Object$entries$_i[1];
                    this.plan(state, factionId, commands);
                  }
                  results = this.execute(state);
                  settleNotes = this.settle(state);
                  endResult = this.endTurn(state);
                  this.lastLog = {
                    planned: [].concat(this.queues.values()).flat(),
                    results: results,
                    settleNotes: settleNotes,
                    endResult: endResult,
                    turnAfter: state.turn
                  };
                  this.clearPlans();
                  return _context2.abrupt("return", this.lastLog);
                case 10:
                case "end":
                  return _context2.stop();
              }
            }, _callee2, this);
          }));
          function runTurn(_x, _x2) {
            return _runTurn.apply(this, arguments);
          }
          return runTurn;
        }();
        _proto.getLastLog = function getLastLog() {
          return this.lastLog;
        };
        _proto.requireRules = function requireRules() {
          if (!this.rules) {
            throw new Error('TurnRules not loaded. Call ensureRules() or setRules() first.');
          }
          return this.rules;
        };
        _proto.requireBalance = function requireBalance() {
          if (!this.balance) {
            throw new Error('Balance not loaded. Call ensureRules() or setBalance() first.');
          }
          return this.balance;
        };
        _proto.collectCommandsInFactionOrder = function collectCommandsInFactionOrder(state) {
          var ordered = [];
          var factionIds = Array.from(state.factions.keys()).sort();
          for (var _iterator3 = _createForOfIteratorHelperLoose(factionIds), _step3; !(_step3 = _iterator3()).done;) {
            var _this$queues$get2;
            var id = _step3.value;
            ordered.push.apply(ordered, (_this$queues$get2 = this.queues.get(id)) != null ? _this$queues$get2 : []);
          }
          return ordered;
        };
        _proto.commandBelongsToPhase = function commandBelongsToPhase(type, phase, rules) {
          switch (phase) {
            case 'domestic':
              return rules.domesticCommands.includes(type);
            case 'diplomacy':
              return false;
            case 'move':
              return rules.moveCommands.includes(type);
            case 'battle':
              return false;
            default:
              return false;
          }
        };
        _proto.executeOne = function executeOne(state, cmd, rules, balance, phase, rng) {
          var _this2 = this;
          if (cmd.generalCode !== undefined) {
            var general = state.getGeneral(cmd.generalCode);
            if (!general) {
              return {
                command: cmd,
                ok: false,
                message: "unknown general " + cmd.generalCode
              };
            }
            if (rules.skipGeneralStatuses.includes(general.status)) {
              return {
                command: cmd,
                ok: false,
                skipped: true,
                message: "skipped: general status " + general.status
              };
            }
          }
          switch (cmd.type) {
            case '농업개발':
            case '상업개발':
            case '방어강화':
            case '징병':
            case '치수':
            case '선정':
            case '포상':
            case '훈련':
            case '시장거래':
            case '무장보내기':
            case '물자보내기':
              // Queued turn path: no success RNG (deterministic). Immediate UI passes rng.
              return Domestic.apply(state, cmd, balance);
            case '등용':
              return Recruit.apply(state, cmd, balance, rng, this.recruitFactionsThisTurn);
            case '탐색':
              return Search.apply(state, cmd, balance, rng);
            case '내응':
              return Search.applyPoach(state, cmd, balance, rng, this.recruitFactionsThisTurn);
            case '설득':
            case '석방':
            case '처형':
            case '투옥':
              return Captive.apply(state, cmd, balance, rng);
            case '출진':
              return this.mapEncounter.resolve(state, cmd, balance, function (code) {
                return _this2.markDefeat(code);
              });
            default:
              return {
                command: cmd,
                ok: false,
                message: "unsupported command " + cmd.type
              };
          }
        };
        return TurnEngine;
      }());
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/types.ts", ['cc'], function () {
  var cclegacy;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
    }],
    execute: function () {
      cclegacy._RF.push({}, "45f4bB8uFVLRoDgarVPdnsp", "types", undefined);
      /** Raw general record as stored in JSON (Korean keys). */
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/UiExclusivePresenter.ts", ['cc'], function (exports) {
  var cclegacy;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
    }],
    execute: function () {
      cclegacy._RF.push({}, "8d74aaRKbNGVrmCXGp4DUyp", "UiExclusivePresenter", undefined);
      /**
       * Mutual exclusion for map detail panels.
       * Safe zones: left HUD / bottom advice / BR minimap stay independent;
       * at most one of Context | Domestic | Stub is active.
       */
      var UiExclusivePresenter = exports('UiExclusivePresenter', /*#__PURE__*/function () {
        function UiExclusivePresenter(hooks) {
          this.kind = 'none';
          this.hooks = void 0;
          this.hooks = hooks;
        }
        var _proto = UiExclusivePresenter.prototype;
        _proto.getKind = function getKind() {
          return this.kind;
        }

        /** Count of active detail panels (must be 0 or 1). */;
        _proto.getActiveDetailCount = function getActiveDetailCount() {
          return this.kind === 'none' ? 0 : 1;
        };
        _proto.showPanel = function showPanel(kind) {
          this.kind = kind;
          this.hooks.showContext(kind === 'context');
          this.hooks.showDomestic(kind === 'domestic');
          this.hooks.showStub(kind === 'stub');
        };
        _proto.closeAll = function closeAll() {
          this.showPanel('none');
        }

        /** Open context only when no higher-priority detail (domestic/stub) is up. */;
        _proto.showContextIfIdle = function showContextIfIdle() {
          if (this.kind === 'domestic' || this.kind === 'stub') {
            return;
          }
          this.showPanel('context');
        };
        return UiExclusivePresenter;
      }());
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/UiStrings.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './JsonRepository.ts'], function (exports) {
  var _asyncToGenerator, _regeneratorRuntime, cclegacy, loadJson;
  return {
    setters: [function (module) {
      _asyncToGenerator = module.asyncToGenerator;
      _regeneratorRuntime = module.regeneratorRuntime;
    }, function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      loadJson = module.loadJson;
    }],
    execute: function () {
      exports({
        loadUiStrings: loadUiStrings,
        resetUiStringsCache: resetUiStringsCache
      });
      cclegacy._RF.push({}, "27071bLKqlFer8dBb4q1dyq", "UiStrings", undefined);
      var cached = null;
      function loadUiStrings() {
        return _loadUiStrings.apply(this, arguments);
      }
      function _loadUiStrings() {
        _loadUiStrings = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee() {
          return _regeneratorRuntime().wrap(function _callee$(_context) {
            while (1) switch (_context.prev = _context.next) {
              case 0:
                if (!cached) {
                  _context.next = 2;
                  break;
                }
                return _context.abrupt("return", cached);
              case 2:
                _context.next = 4;
                return loadJson('ui_strings.json');
              case 4:
                cached = _context.sent;
                return _context.abrupt("return", cached);
              case 6:
              case "end":
                return _context.stop();
            }
          }, _callee);
        }));
        return _loadUiStrings.apply(this, arguments);
      }
      function resetUiStringsCache() {
        cached = null;
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/UnitType.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './JsonRepository.ts'], function (exports) {
  var _asyncToGenerator, _regeneratorRuntime, cclegacy, loadJson;
  return {
    setters: [function (module) {
      _asyncToGenerator = module.asyncToGenerator;
      _regeneratorRuntime = module.regeneratorRuntime;
    }, function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      loadJson = module.loadJson;
    }],
    execute: function () {
      exports({
        getUnitType: getUnitType,
        isUnitAllowedInWorld: isUnitAllowedInWorld,
        listUnitsForWorld: listUnitsForWorld,
        loadUnitTypes: loadUnitTypes,
        resetUnitTypesCache: resetUnitTypesCache
      });
      cclegacy._RF.push({}, "dccdbuA8cdDybNcvW+NW0Y/", "UnitType", undefined);
      var cached = null;
      function loadUnitTypes() {
        return _loadUnitTypes.apply(this, arguments);
      }
      function _loadUnitTypes() {
        _loadUnitTypes = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee() {
          var _data$types;
          var data;
          return _regeneratorRuntime().wrap(function _callee$(_context) {
            while (1) switch (_context.prev = _context.next) {
              case 0:
                if (!cached) {
                  _context.next = 2;
                  break;
                }
                return _context.abrupt("return", cached);
              case 2:
                _context.next = 4;
                return loadJson('unit_types.json');
              case 4:
                data = _context.sent;
                cached = (_data$types = data.types) != null ? _data$types : [];
                return _context.abrupt("return", cached);
              case 7:
              case "end":
                return _context.stop();
            }
          }, _callee);
        }));
        return _loadUnitTypes.apply(this, arguments);
      }
      function resetUnitTypesCache() {
        cached = null;
      }
      function getUnitType(types, id) {
        var _types$find;
        return (_types$find = types.find(function (t) {
          return t.id === id;
        })) != null ? _types$find : null;
      }
      function isUnitAllowedInWorld(type, world) {
        return type.worlds.includes(world);
      }
      function listUnitsForWorld(types, world) {
        return types.filter(function (t) {
          return isUnitAllowedInWorld(t, world);
        });
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/Victory.ts", ['cc'], function (exports) {
  var cclegacy;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
    }],
    execute: function () {
      exports({
        evaluateUnifyEnd: evaluateUnifyEnd,
        isUnified: isUnified
      });
      cclegacy._RF.push({}, "b9500UEW15Dtp7TRPLNgnok", "Victory", undefined);
      /**
       * End-of-turn victory / defeat evaluation.
       * Used when turn_rules.victory.mode === "unify".
       *
       * - 승리: one faction owns every claimed city (and at least one city) — 통일
       * - 패배: optional playerFactionId has zero owned cities (군주 세력 멸망)
       * - otherwise 진행
       */
      function evaluateUnifyEnd(state, playerFactionId) {
        if (playerFactionId === void 0) {
          playerFactionId = null;
        }
        if (playerFactionId) {
          var player = state.getFaction(playerFactionId);
          var owned = player ? [].concat(state.cities.values()).filter(function (c) {
            return c.factionId === playerFactionId;
          }).length : 0;
          if (!player || owned === 0) {
            return '패배';
          }
        }
        if (isUnified(state)) {
          return '승리';
        }
        return '진행';
      }

      /** True when one faction owns every currently claimed city (and at least one). */
      function isUnified(state) {
        var claimed = [].concat(state.cities.values()).filter(function (c) {
          return c.factionId !== null;
        });
        if (claimed.length === 0) {
          return false;
        }
        var owner = claimed[0].factionId;
        return claimed.every(function (c) {
          return c.factionId === owner;
        });
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/WallRule.ts", ['cc'], function (exports) {
  var cclegacy;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
    }],
    execute: function () {
      cclegacy._RF.push({}, "36acbljASFOZabd+wlVEStA", "WallRule", undefined);
      var WallRule = exports('WallRule', /*#__PURE__*/function () {
        function WallRule() {}
        WallRule.isInside = function isInside(pos, wall) {
          if (!wall.enabled || wall.hp <= 0) {
            return false;
          }
          return pos.q >= wall.insideMinCol;
        }

        /** Attack/defense multiplier for a unit standing inside intact walls. */;
        WallRule.combatMultiplier = function combatMultiplier(pos, wall) {
          return this.isInside(pos, wall) ? 1 + wall.wallBonus : 1;
        };
        WallRule.applySiegeDamage = function applySiegeDamage(wall, damage) {
          if (!wall.enabled) {
            return;
          }
          wall.hp = Math.max(0, wall.hp - Math.max(0, damage));
        };
        return WallRule;
      }());
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/WorldCatalog.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './JsonRepository.ts'], function (exports) {
  var _asyncToGenerator, _regeneratorRuntime, cclegacy, loadJson;
  return {
    setters: [function (module) {
      _asyncToGenerator = module.asyncToGenerator;
      _regeneratorRuntime = module.regeneratorRuntime;
    }, function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      loadJson = module.loadJson;
    }],
    execute: function () {
      exports({
        loadWorldCatalog: loadWorldCatalog,
        playableWorlds: playableWorlds,
        resetWorldCatalogCache: resetWorldCatalogCache,
        worldName: worldName
      });
      cclegacy._RF.push({}, "fa2daUAKQtB9YTr+ddF5HXf", "WorldCatalog", undefined);
      var cached = null;
      function loadWorldCatalog() {
        return _loadWorldCatalog.apply(this, arguments);
      }
      function _loadWorldCatalog() {
        _loadWorldCatalog = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee() {
          var _data$worlds;
          var data;
          return _regeneratorRuntime().wrap(function _callee$(_context) {
            while (1) switch (_context.prev = _context.next) {
              case 0:
                if (!cached) {
                  _context.next = 2;
                  break;
                }
                return _context.abrupt("return", cached);
              case 2:
                _context.next = 4;
                return loadJson('worlds.json');
              case 4:
                data = _context.sent;
                cached = (_data$worlds = data.worlds) != null ? _data$worlds : [];
                return _context.abrupt("return", cached);
              case 7:
              case "end":
                return _context.stop();
            }
          }, _callee);
        }));
        return _loadWorldCatalog.apply(this, arguments);
      }
      function resetWorldCatalogCache() {
        cached = null;
      }
      function playableWorlds(defs) {
        return defs.filter(function (w) {
          return w.playable;
        });
      }
      function worldName(defs, id) {
        var _found$name;
        var found = defs.find(function (w) {
          return w.id === id;
        });
        return (_found$name = found == null ? void 0 : found.name) != null ? _found$name : "\uC138\uACC4 " + id;
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/WorldHexGeom.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc'], function (exports) {
  var _createForOfIteratorHelperLoose, cclegacy;
  return {
    setters: [function (module) {
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
    }, function (module) {
      cclegacy = module.cclegacy;
    }],
    execute: function () {
      exports({
        averagePixel: averagePixel,
        axialRound: axialRound,
        hexCornerOffsets: hexCornerOffsets,
        hexToPixel: hexToPixel,
        pixelToHex: pixelToHex
      });
      cclegacy._RF.push({}, "22283xPPEJO/L8TLW/nHZXD", "WorldHexGeom", undefined);
      var SQRT3 = Math.sqrt(3);

      /** Pointy-top axial → pixel (origin at hex 0,0 center). */
      function hexToPixel(h, size) {
        var x = size * (SQRT3 * h.q + SQRT3 / 2 * h.r);
        var y = size * (3 / 2 * h.r);
        return {
          x: x,
          y: y
        };
      }

      /** Pixel → fractional axial, then cube-round to nearest hex. */
      function pixelToHex(x, y, size) {
        var q = (SQRT3 / 3 * x - 1 / 3 * y) / size;
        var r = 2 / 3 * y / size;
        return axialRound(q, r);
      }
      function axialRound(q, r) {
        var x = q;
        var z = r;
        var y = -x - z;
        var rx = Math.round(x);
        var ry = Math.round(y);
        var rz = Math.round(z);
        var xDiff = Math.abs(rx - x);
        var yDiff = Math.abs(ry - y);
        var zDiff = Math.abs(rz - z);
        if (xDiff > yDiff && xDiff > zDiff) {
          rx = -ry - rz;
        } else if (yDiff > zDiff) {
          ry = -rx - rz;
        } else {
          rz = -rx - ry;
        }
        return {
          q: rx,
          r: rz
        };
      }

      /** Six corner offsets for a pointy-top hex polygon (local space). */
      function hexCornerOffsets(size) {
        var corners = [];
        for (var i = 0; i < 6; i += 1) {
          var angle = Math.PI / 180 * (60 * i - 30);
          corners.push({
            x: size * Math.cos(angle),
            y: size * Math.sin(angle)
          });
        }
        return corners;
      }
      function averagePixel(hexes, size) {
        if (hexes.length === 0) {
          return {
            x: 0,
            y: 0
          };
        }
        var sx = 0;
        var sy = 0;
        for (var _iterator = _createForOfIteratorHelperLoose(hexes), _step; !(_step = _iterator()).done;) {
          var h = _step.value;
          var p = hexToPixel(h, size);
          sx += p.x;
          sy += p.y;
        }
        return {
          x: sx / hexes.length,
          y: sy / hexes.length
        };
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/WorldHexMap.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './SeededRng.ts', './HexGrid.ts', './OwnershipPartition.ts', './RoadGraph.ts', './SilhouetteProvider.ts', './TerrainLayer.ts', './TerrainMove.ts'], function (exports) {
  var _createForOfIteratorHelperLoose, cclegacy, SeededRng, hexKey, hexNeighbors, hexDistance, sampleCityTargets, placeSeeds, partitionOwnedLand, expandCityToMinFromUnowned, pyramidExpectedMean, buildRoadGraph, WORLD_DEFAULT_COLS, EAST_ASIA_DEFAULT_COLS, WORLD_DEFAULT_ROWS, EAST_ASIA_DEFAULT_ROWS, buildSilhouette, buildTerrainLayer;
  return {
    setters: [function (module) {
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
    }, function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      SeededRng = module.SeededRng;
    }, function (module) {
      hexKey = module.hexKey;
      hexNeighbors = module.hexNeighbors;
      hexDistance = module.hexDistance;
    }, function (module) {
      sampleCityTargets = module.sampleCityTargets;
      placeSeeds = module.placeSeeds;
      partitionOwnedLand = module.partitionOwnedLand;
      expandCityToMinFromUnowned = module.expandCityToMinFromUnowned;
      pyramidExpectedMean = module.pyramidExpectedMean;
      var _setter = {};
      _setter.expandCityToMinFromUnowned = module.expandCityToMinFromUnowned;
      _setter.populationNorm = module.populationNorm;
      _setter.pyramidExpectedMean = module.pyramidExpectedMean;
      _setter.pyramidSizeWeight = module.pyramidSizeWeight;
      _setter.resolveGeoZone = module.resolveGeoZone;
      _setter.samplePopWeightedPyramidSize = module.samplePopWeightedPyramidSize;
      exports(_setter);
    }, function (module) {
      buildRoadGraph = module.buildRoadGraph;
      var _setter = {};
      _setter.pathMoveCost = module.pathMoveCost;
      _setter.roadCrossesMountain = module.roadCrossesMountain;
      exports(_setter);
    }, function (module) {
      WORLD_DEFAULT_COLS = module.WORLD_DEFAULT_COLS;
      EAST_ASIA_DEFAULT_COLS = module.EAST_ASIA_DEFAULT_COLS;
      WORLD_DEFAULT_ROWS = module.WORLD_DEFAULT_ROWS;
      EAST_ASIA_DEFAULT_ROWS = module.EAST_ASIA_DEFAULT_ROWS;
      buildSilhouette = module.buildSilhouette;
    }, function (module) {
      buildTerrainLayer = module.buildTerrainLayer;
    }, function (module) {
      var _setter = {};
      _setter.terrainBlocksTravel = module.terrainBlocksTravel;
      _setter.terrainIsOwnable = module.terrainIsOwnable;
      _setter.terrainMoveCost = module.terrainMoveCost;
      exports(_setter);
    }],
    execute: function () {
      exports({
        cityClustersTouch: cityClustersTouch,
        generateWorldHexMap: generateWorldHexMap,
        isTerritoryConnected: isTerritoryConnected,
        landFullyPartitioned: landFullyPartitioned,
        landOwnershipConsistent: landOwnershipConsistent,
        silhouetteBounding: silhouetteBounding,
        territoriesOverlap: territoriesOverlap,
        territorySizeStats: territorySizeStats
      });
      cclegacy._RF.push({}, "6d31aFNYi5O6ZrvZ2B9qZTP", "WorldHexMap", undefined);
      /** Absolute floor — 1~2 hex cities are forbidden. */
      var ABS_MIN_HEXES = 3;
      var DEFAULT_MIN = 3;
      var DEFAULT_MAX = 10;
      /** Player home / 내 도시 floor (global cities stay at ABS_MIN_HEXES). */
      var HOME_MIN_HEXES = exports('HOME_MIN_HEXES', 5);

      /**
       * Deterministic world hex map.
       * World1 (`scope:'world'`): full-world silhouette, pyramid(+pop) territories 3..10,
       * home city clamped 5..10, leftover land unowned (gray), mountains block, deserts +1.
       */
      function generateWorldHexMap(cities, options) {
        var _options$minHexes, _options$maxHexes, _options$homeMinHexes, _options$homeCityCode, _options$scope, _options$gridCols, _options$gridRows, _options$unownedFract;
        var minHexes = Math.max(ABS_MIN_HEXES, (_options$minHexes = options.minHexes) != null ? _options$minHexes : DEFAULT_MIN);
        var maxHexes = Math.max(minHexes, (_options$maxHexes = options.maxHexes) != null ? _options$maxHexes : DEFAULT_MAX);
        var homeMinHexes = Math.max(minHexes, Math.min(maxHexes, (_options$homeMinHexes = options.homeMinHexes) != null ? _options$homeMinHexes : HOME_MIN_HEXES));
        var homeCityCode = (_options$homeCityCode = options.homeCityCode) != null ? _options$homeCityCode : null;
        var scope = (_options$scope = options.scope) != null ? _options$scope : 'world';
        var baseCols = (_options$gridCols = options.gridCols) != null ? _options$gridCols : scope === 'world' ? WORLD_DEFAULT_COLS : EAST_ASIA_DEFAULT_COLS;
        var baseRows = (_options$gridRows = options.gridRows) != null ? _options$gridRows : scope === 'world' ? WORLD_DEFAULT_ROWS : EAST_ASIA_DEFAULT_ROWS;
        var unownedFraction = (_options$unownedFract = options.unownedFraction) != null ? _options$unownedFract : scope === 'world' ? 0.38 : 0.25;
        var rng = new SeededRng(options.seed >>> 0);
        var infos = cities.map(function (c) {
          return typeof c === 'string' ? {
            code: c
          } : {
            code: c.code,
            country: c.country,
            region: c.region,
            population: c.population
          };
        });
        infos.sort(function (a, b) {
          return a.code.localeCompare(b.code);
        });
        var n = Math.max(1, infos.length);
        var _ensureLandCapacity = ensureLandCapacity(scope, n, minHexes, maxHexes, baseCols, baseRows, unownedFraction),
          land = _ensureLandCapacity.land,
          sea = _ensureLandCapacity.sea,
          landZone = _ensureLandCapacity.landZone,
          cols = _ensureLandCapacity.cols,
          rows = _ensureLandCapacity.rows;
        var terrainLayer = buildTerrainLayer(land, landZone, scope, cols, rows, rng);
        var codes = infos.map(function (i) {
          return i.code;
        });
        var populations = new Map();
        for (var _iterator = _createForOfIteratorHelperLoose(infos), _step; !(_step = _iterator()).done;) {
          var info = _step.value;
          if (typeof info.population === 'number' && info.population > 0) {
            populations.set(info.code, info.population);
          }
        }
        var perCityMin = new Map();
        if (homeCityCode && codes.includes(homeCityCode)) {
          perCityMin.set(homeCityCode, homeMinHexes);
        }
        var targets = sampleCityTargets(codes, terrainLayer.ownableHexes.length, minHexes, maxHexes, rng, {
          unownedFraction: unownedFraction,
          populations: populations,
          perCityMin: perCityMin
        });
        var seeds = placeSeeds(infos, terrainLayer.ownableHexes, landZone, terrainLayer.terrain, rng);
        var owned = partitionOwnedLand(terrainLayer.ownableHexes, seeds, targets, terrainLayer.terrain, rng, minHexes);

        // Home guarantee: expand into adjacent unowned ownable (plain preferred) if still < homeMin.
        if (homeCityCode && owned.cityToHexes.has(homeCityCode)) {
          var ownableSet = new Set(terrainLayer.ownableHexes.map(hexKey));
          expandCityToMinFromUnowned(homeCityCode, owned.cityToHexes, owned.hexToCity, ownableSet, terrainLayer.terrain, homeMinHexes, rng);
        }

        // Rebuild unowned after optional home expansion.
        var leftoverOwnable = [];
        for (var _iterator2 = _createForOfIteratorHelperLoose(terrainLayer.ownableHexes), _step2; !(_step2 = _iterator2()).done;) {
          var h = _step2.value;
          if (!owned.hexToCity.has(hexKey(h))) {
            leftoverOwnable.push(h);
          }
        }
        var unownedLandHexes = mergeUnowned(leftoverOwnable, terrainLayer.mountainHexes);
        var landSet = new Set(land.map(hexKey));
        var roadGraph = buildRoadGraph(owned.cityToHexes, terrainLayer.terrain, landSet, 2);
        var territories = infos.map(function (info) {
          var _owned$cityToHexes$ge;
          return {
            cityCode: info.code,
            hexes: (_owned$cityToHexes$ge = owned.cityToHexes.get(info.code)) != null ? _owned$cityToHexes$ge : []
          };
        });
        return {
          territories: territories,
          cityToHexes: owned.cityToHexes,
          hexToCity: owned.hexToCity,
          landHexes: land,
          seaHexes: sea,
          unownedLandHexes: unownedLandHexes,
          terrain: terrainLayer.terrain,
          moveCost: terrainLayer.moveCost,
          mountainHexes: terrainLayer.mountainHexes,
          mountainRidges: terrainLayer.mountainRidges,
          desertHexes: terrainLayer.desertHexes,
          plainHexes: terrainLayer.plainHexes,
          roads: roadGraph.roads,
          roadHexes: roadGraph.roadHexes,
          seedSpacing: estimateSeedSpacing(seeds),
          cols: cols,
          rows: rows,
          scope: scope
        };
      }
      function ensureLandCapacity(scope, cityCount, minHexes, maxHexes, baseCols, baseRows, unownedFraction) {
        // Claim budget ≈ cities × pyramid mean; land must also leave unowned residual.
        var claimNeed = Math.ceil(cityCount * pyramidExpectedMean(minHexes, maxHexes));
        var hardMinOwnable = Math.ceil(claimNeed / Math.max(0.2, 1 - unownedFraction));
        var hardMinLand = Math.max(cityCount * minHexes, hardMinOwnable);
        var cols = Math.max(1, baseCols);
        var rows = Math.max(1, baseRows);
        var built = buildSilhouette(scope, cols, rows);
        var guard = 0;
        while (built.land.length < hardMinLand && guard < 40) {
          guard += 1;
          var need = hardMinLand / Math.max(1, built.land.length);
          var factor = Math.min(1.25, Math.max(1.06, Math.sqrt(need)));
          cols = Math.max(cols + 1, Math.ceil(cols * factor));
          rows = Math.max(rows + 1, Math.ceil(rows * factor));
          built = buildSilhouette(scope, cols, rows);
        }
        if (built.land.length < cityCount * minHexes) {
          throw new Error("WorldHexMap: land=" + built.land.length + " < cities\xD7min (" + cityCount * minHexes + "); grid " + cols + "x" + rows);
        }
        return built;
      }
      function mergeUnowned(ownableLeft, mountains) {
        var seen = new Set();
        var out = [];
        for (var _iterator3 = _createForOfIteratorHelperLoose(ownableLeft.concat(mountains)), _step3; !(_step3 = _iterator3()).done;) {
          var h = _step3.value;
          var k = hexKey(h);
          if (seen.has(k)) {
            continue;
          }
          seen.add(k);
          out.push(h);
        }
        return out;
      }
      function isTerritoryConnected(hexes) {
        if (hexes.length === 0) {
          return false;
        }
        var set = new Set(hexes.map(hexKey));
        var start = hexes[0];
        var seen = new Set();
        var queue = [start];
        seen.add(hexKey(start));
        while (queue.length > 0) {
          var cur = queue.shift();
          for (var _iterator4 = _createForOfIteratorHelperLoose(hexNeighbors(cur)), _step4; !(_step4 = _iterator4()).done;) {
            var n = _step4.value;
            var k = hexKey(n);
            if (!set.has(k) || seen.has(k)) {
              continue;
            }
            seen.add(k);
            queue.push(n);
          }
        }
        return seen.size === hexes.length;
      }
      function territoriesOverlap(map) {
        var seen = new Set();
        for (var _iterator5 = _createForOfIteratorHelperLoose(map.hexToCity), _step5; !(_step5 = _iterator5()).done;) {
          var _step5$value = _step5.value,
            key = _step5$value[0];
          if (seen.has(key)) {
            return true;
          }
          seen.add(key);
        }
        var count = 0;
        for (var _iterator6 = _createForOfIteratorHelperLoose(map.territories), _step6; !(_step6 = _iterator6()).done;) {
          var t = _step6.value;
          for (var _iterator7 = _createForOfIteratorHelperLoose(t.hexes), _step7; !(_step7 = _iterator7()).done;) {
            var h = _step7.value;
            count += 1;
            if (map.hexToCity.get(hexKey(h)) !== t.cityCode) {
              return true;
            }
          }
        }
        return count !== map.hexToCity.size;
      }
      function cityClustersTouch(map, a, b) {
        var _map$cityToHexes$get, _map$cityToHexes$get2;
        var ha = (_map$cityToHexes$get = map.cityToHexes.get(a)) != null ? _map$cityToHexes$get : [];
        var setB = new Set(((_map$cityToHexes$get2 = map.cityToHexes.get(b)) != null ? _map$cityToHexes$get2 : []).map(hexKey));
        for (var _iterator8 = _createForOfIteratorHelperLoose(ha), _step8; !(_step8 = _iterator8()).done;) {
          var h = _step8.value;
          for (var _iterator9 = _createForOfIteratorHelperLoose(hexNeighbors(h)), _step9; !(_step9 = _iterator9()).done;) {
            var n = _step9.value;
            if (setB.has(hexKey(n))) {
              return true;
            }
          }
        }
        return false;
      }

      /** Every land hex is either city-owned or listed unowned; sea never owned. */
      function landOwnershipConsistent(map) {
        if (map.landHexes.length === 0) {
          return false;
        }
        var ownedOrUnowned = new Set();
        for (var _iterator10 = _createForOfIteratorHelperLoose(map.hexToCity), _step10; !(_step10 = _iterator10()).done;) {
          var _step10$value = _step10.value,
            k = _step10$value[0];
          ownedOrUnowned.add(k);
        }
        for (var _iterator11 = _createForOfIteratorHelperLoose(map.unownedLandHexes), _step11; !(_step11 = _iterator11()).done;) {
          var h = _step11.value;
          var _k = hexKey(h);
          if (map.hexToCity.has(_k)) {
            return false;
          }
          ownedOrUnowned.add(_k);
        }
        if (ownedOrUnowned.size !== map.landHexes.length) {
          return false;
        }
        for (var _iterator12 = _createForOfIteratorHelperLoose(map.landHexes), _step12; !(_step12 = _iterator12()).done;) {
          var _h = _step12.value;
          if (!ownedOrUnowned.has(hexKey(_h))) {
            return false;
          }
        }
        for (var _iterator13 = _createForOfIteratorHelperLoose(map.seaHexes), _step13; !(_step13 = _iterator13()).done;) {
          var _h2 = _step13.value;
          if (map.hexToCity.has(hexKey(_h2))) {
            return false;
          }
        }
        return true;
      }

      /** @deprecated Full partition is no longer required (unowned land is intentional). */
      function landFullyPartitioned(map) {
        return map.unownedLandHexes.length === 0 && landOwnershipConsistent(map);
      }
      function silhouetteBounding(map) {
        var minQ = Number.POSITIVE_INFINITY;
        var maxQ = Number.NEGATIVE_INFINITY;
        var minR = Number.POSITIVE_INFINITY;
        var maxR = Number.NEGATIVE_INFINITY;
        for (var _iterator14 = _createForOfIteratorHelperLoose(map.landHexes), _step14; !(_step14 = _iterator14()).done;) {
          var h = _step14.value;
          minQ = Math.min(minQ, h.q);
          maxQ = Math.max(maxQ, h.q);
          minR = Math.min(minR, h.r);
          maxR = Math.max(maxR, h.r);
        }
        return {
          minQ: minQ,
          maxQ: maxQ,
          minR: minR,
          maxR: maxR
        };
      }
      function territorySizeStats(map) {
        var histogram = new Map();
        var min = Number.POSITIVE_INFINITY;
        var max = 0;
        var sum = 0;
        for (var _iterator15 = _createForOfIteratorHelperLoose(map.territories), _step15; !(_step15 = _iterator15()).done;) {
          var _histogram$get;
          var t = _step15.value;
          var s = t.hexes.length;
          min = Math.min(min, s);
          max = Math.max(max, s);
          sum += s;
          histogram.set(s, ((_histogram$get = histogram.get(s)) != null ? _histogram$get : 0) + 1);
        }
        var unownedCount = map.unownedLandHexes.length;
        return {
          min: map.territories.length === 0 ? 0 : min,
          max: max,
          avg: map.territories.length === 0 ? 0 : sum / map.territories.length,
          histogram: histogram,
          unownedCount: unownedCount,
          unownedRatio: map.landHexes.length === 0 ? 0 : unownedCount / map.landHexes.length
        };
      }
      function estimateSeedSpacing(seeds) {
        var list = Array.from(seeds.values());
        if (list.length < 2) {
          return 8;
        }
        var total = 0;
        var count = 0;
        for (var i = 0; i < list.length; i += 1) {
          var best = Number.POSITIVE_INFINITY;
          for (var j = 0; j < list.length; j += 1) {
            if (i === j) {
              continue;
            }
            best = Math.min(best, hexDistance(list[i], list[j]));
          }
          if (Number.isFinite(best)) {
            total += best;
            count += 1;
          }
        }
        return count > 0 ? Math.max(3, total / count) : 8;
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/WorldHexRenderer.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './HexGrid.ts', './WorldHexGeom.ts', './CityLabelLayout.ts', './CityNamePlate.ts', './MapConfig.ts', './HexCornerOrnaments.ts'], function (exports) {
  var _createForOfIteratorHelperLoose, _extends, cclegacy, Color, Node, Layers, UITransform, Label, hexKey, hexNeighbors, externalClusterEdges, hexToPixel, averagePixel, pixelToHex, hexCornerOffsets, boundsFromCityCenters, resolveCityLabelPlacements, labelPriorityForBorder, cityNamePlateSize, CITY_LABEL_FONT_DEFAULT, cityBorderKind, cityBorderColor, DEFAULT_FANTASY_BOX, selectNonOverlappingCityOrnaments, HEX_ORNAMENT_SIZE, HEX_ORNAMENT_MIN_DIST;
  return {
    setters: [function (module) {
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
      _extends = module.extends;
    }, function (module) {
      cclegacy = module.cclegacy;
      Color = module.Color;
      Node = module.Node;
      Layers = module.Layers;
      UITransform = module.UITransform;
      Label = module.Label;
    }, function (module) {
      hexKey = module.hexKey;
      hexNeighbors = module.hexNeighbors;
      externalClusterEdges = module.externalClusterEdges;
      exports('perimeterHexes', module.perimeterHexes);
    }, function (module) {
      hexToPixel = module.hexToPixel;
      averagePixel = module.averagePixel;
      pixelToHex = module.pixelToHex;
      hexCornerOffsets = module.hexCornerOffsets;
    }, function (module) {
      boundsFromCityCenters = module.boundsFromCityCenters;
      resolveCityLabelPlacements = module.resolveCityLabelPlacements;
      labelPriorityForBorder = module.labelPriorityForBorder;
    }, function (module) {
      cityNamePlateSize = module.cityNamePlateSize;
      CITY_LABEL_FONT_DEFAULT = module.CITY_LABEL_FONT_DEFAULT;
      var _setter = {};
      _setter.CITY_LABEL_FONT_BASE = module.CITY_LABEL_FONT_BASE;
      _setter.CITY_LABEL_FONT_DEFAULT = module.CITY_LABEL_FONT_DEFAULT;
      _setter.CITY_LABEL_FONT_MIN = module.CITY_LABEL_FONT_MIN;
      _setter.cityNamePlateSize = module.cityNamePlateSize;
      exports(_setter);
    }, function (module) {
      cityBorderKind = module.cityBorderKind;
      cityBorderColor = module.cityBorderColor;
      DEFAULT_FANTASY_BOX = module.DEFAULT_FANTASY_BOX;
    }, function (module) {
      selectNonOverlappingCityOrnaments = module.selectNonOverlappingCityOrnaments;
      HEX_ORNAMENT_SIZE = module.HEX_ORNAMENT_SIZE;
      HEX_ORNAMENT_MIN_DIST = module.HEX_ORNAMENT_MIN_DIST;
      var _setter = {};
      _setter.HEX_ORNAMENT_MIN_DIST = module.HEX_ORNAMENT_MIN_DIST;
      _setter.HEX_ORNAMENT_SIZE = module.HEX_ORNAMENT_SIZE;
      _setter.collectExternalVertices = module.collectExternalVertices;
      _setter.ornamentsRespectMinDistance = module.ornamentsRespectMinDistance;
      _setter.selectNonOverlappingCityOrnaments = module.selectNonOverlappingCityOrnaments;
      exports(_setter);
    }],
    execute: function () {
      exports({
        applyCityLabelLayout: applyCityLabelLayout,
        buildCityRenderList: buildCityRenderList,
        clusterOutlineFromTokens: clusterOutlineFromTokens,
        coastalSeaHexes: coastalSeaHexes,
        ensureCityLabel: ensureCityLabel,
        hexColorToColor: hexColorToColor,
        lookupCityAtPixel: lookupCityAtPixel,
        paintCityCluster: paintCityCluster,
        paintCityCornerOrnaments: paintCityCornerOrnaments,
        paintCityNamePlates: paintCityNamePlates,
        paintCityTerritory: paintCityTerritory,
        paintClusterOutline: paintClusterOutline,
        paintClusterOutlineTriple: paintClusterOutlineTriple,
        paintDesertLand: paintDesertLand,
        paintMountainBarrier: paintMountainBarrier,
        paintMountainLand: paintMountainLand,
        paintRoadTiles: paintRoadTiles,
        paintSeaBackdrop: paintSeaBackdrop,
        paintSeaHexes: paintSeaHexes,
        paintSilverCornerOrnament: paintSilverCornerOrnament,
        paintTerritoryHexes: paintTerritoryHexes,
        paintUnownedLand: paintUnownedLand
      });
      cclegacy._RF.push({}, "c58d0zVozJPyouVdfXIrVmb", "WorldHexRenderer", undefined);
      /** Larger hex → wider map → city centers farther apart for name plates.
       * 72 = prior 36 ×2 so 100% zoom shows ~2× hex on screen (with scale retune). */
      var WORLD_HEX_SIZE = exports('WORLD_HEX_SIZE', 72);
      /** Deep teal/navy sea — distinct from land faction fills and canvas clear. */
      var SEA_FILL = exports('SEA_FILL', new Color(18, 72, 88, 230));
      /** Unowned wilderness (no city) — neutral gray. */
      var UNOWNED_FILL = exports('UNOWNED_FILL', new Color(128, 132, 138, 255));
      /** Desert sand tone (passable, moveCost+1). */
      var DESERT_FILL = exports('DESERT_FILL', new Color(210, 178, 112, 255));
      /** Mountain foothill fill under isometric peaks (blocked). */
      var MOUNTAIN_FILL = exports('MOUNTAIN_FILL', new Color(108, 96, 78, 255));
      /** Thick black barrier where passable land meets mountains. */
      var MOUNTAIN_BARRIER = exports('MOUNTAIN_BARRIER', new Color(12, 10, 8, 255));
      /** Resources paths for original World1 icons (generated PNGs). */
      var MOUNTAIN_ICON_PATH = exports('MOUNTAIN_ICON_PATH', 'textures/worldmap/mountain_icon');
      var MOUNTAIN_RIDGE_PATH = exports('MOUNTAIN_RIDGE_PATH', 'textures/worldmap/mountain_ridge');
      var ROAD_TILE_PATH = exports('ROAD_TILE_PATH', 'textures/worldmap/road_tile');
      function paintSeaHexes(g, seaHexes, fill, stroke, hexSize) {
        if (fill === void 0) {
          fill = SEA_FILL;
        }
        if (stroke === void 0) {
          stroke = null;
        }
        if (hexSize === void 0) {
          hexSize = WORLD_HEX_SIZE;
        }
        paintTerritoryHexes(g, seaHexes, fill, stroke, hexSize);
      }

      /** Gray unowned land (no city claim). */
      function paintUnownedLand(g, hexes, hexSize) {
        if (hexSize === void 0) {
          hexSize = WORLD_HEX_SIZE;
        }
        paintTerritoryHexes(g, hexes, UNOWNED_FILL, null, hexSize, 1.5, 1.02);
      }

      /** Sand-tone desert fill (still passable). */
      function paintDesertLand(g, hexes, hexSize) {
        if (hexSize === void 0) {
          hexSize = WORLD_HEX_SIZE;
        }
        paintTerritoryHexes(g, hexes, DESERT_FILL, null, hexSize, 1.5, 1.02);
      }

      /**
       * Isometric mountain ridges (Civ/RTK-inspired original drawing).
       * Paints foothills, multi-peak silhouettes spanning ridge clusters, then a thick
       * black jagged barrier on mountain↔passable borders.
       */
      function paintMountainLand(g, hexes, hexSize, ridges) {
        if (hexSize === void 0) {
          hexSize = WORLD_HEX_SIZE;
        }
        if (hexes.length === 0) {
          return;
        }
        paintTerritoryHexes(g, hexes, MOUNTAIN_FILL, null, hexSize, 1.5, 1.04);
        var clusters = ridges && ridges.length > 0 ? ridges : [hexes];
        for (var _iterator = _createForOfIteratorHelperLoose(clusters), _step; !(_step = _iterator()).done;) {
          var ridge = _step.value;
          paintRidgePeaks(g, ridge, hexSize);
        }
        paintMountainBarrier(g, hexes, hexSize);
      }

      /** Procedural iso peaks — taller on ridge interiors, overlapping neighbors. */
      function paintRidgePeaks(g, ridge, hexSize) {
        var set = new Set(ridge.map(hexKey));
        // Paint back-to-front by pixel y so overlaps read as depth.
        var ordered = [].concat(ridge).sort(function (a, b) {
          var pa = hexToPixel(a, hexSize);
          var pb = hexToPixel(b, hexSize);
          return pa.y - pb.y || pa.x - pb.x;
        });
        for (var _iterator2 = _createForOfIteratorHelperLoose(ordered), _step2; !(_step2 = _iterator2()).done;) {
          var h = _step2.value;
          var p = hexToPixel(h, hexSize);
          var mtnN = 0;
          for (var _iterator3 = _createForOfIteratorHelperLoose(hexNeighbors(h)), _step3; !(_step3 = _iterator3()).done;) {
            var n = _step3.value;
            if (set.has(hexKey(n))) {
              mtnN += 1;
            }
          }
          var interior = mtnN >= 3;
          var s = hexSize * (interior ? 0.95 : 0.72);
          // Left lit face
          g.fillColor = new Color(158, 138, 112, 255);
          g.moveTo(p.x, p.y - s * 0.95);
          g.lineTo(p.x - s * 0.85, p.y + s * 0.35);
          g.lineTo(p.x, p.y + s * 0.12);
          g.close();
          g.fill();
          // Right shadow face
          g.fillColor = new Color(112, 94, 74, 255);
          g.moveTo(p.x, p.y - s * 0.95);
          g.lineTo(p.x + s * 0.85, p.y + s * 0.35);
          g.lineTo(p.x, p.y + s * 0.12);
          g.close();
          g.fill();
          // Secondary shoulder peak
          if (interior || mtnN >= 2) {
            var ox = s * 0.35;
            g.fillColor = new Color(148, 128, 104, 255);
            g.moveTo(p.x + ox, p.y - s * 0.55);
            g.lineTo(p.x + ox - s * 0.4, p.y + s * 0.25);
            g.lineTo(p.x + ox + s * 0.35, p.y + s * 0.25);
            g.close();
            g.fill();
            g.fillColor = new Color(100, 86, 68, 255);
            g.moveTo(p.x + ox, p.y - s * 0.55);
            g.lineTo(p.x + ox + s * 0.35, p.y + s * 0.25);
            g.lineTo(p.x + ox, p.y + s * 0.08);
            g.close();
            g.fill();
          }
          // Snow cap
          g.fillColor = new Color(236, 240, 244, 235);
          g.moveTo(p.x, p.y - s * 0.95);
          g.lineTo(p.x - s * 0.22, p.y - s * 0.55);
          g.lineTo(p.x + s * 0.18, p.y - s * 0.52);
          g.close();
          g.fill();
        }
      }

      /**
       * Thick black jagged outline on mountain cluster exterior
       * (passable ↔ mountain barrier from the Civ/RTK reference).
       */
      function paintMountainBarrier(g, mountainHexes, hexSize) {
        if (hexSize === void 0) {
          hexSize = WORLD_HEX_SIZE;
        }
        var corners = hexCornerOffsets(hexSize * 1.02);
        var external = externalClusterEdges(mountainHexes);
        // Outer fat black, then slight inset for jagged weight.
        var layers = [{
          color: MOUNTAIN_BARRIER,
          lineWidth: 7.5
        }, {
          color: new Color(28, 24, 20, 255),
          lineWidth: 4.2
        }, {
          color: MOUNTAIN_BARRIER,
          lineWidth: 2.0
        }];
        for (var _i = 0, _layers = layers; _i < _layers.length; _i++) {
          var layer = _layers[_i];
          g.strokeColor = layer.color;
          g.lineWidth = layer.lineWidth;
          for (var _iterator4 = _createForOfIteratorHelperLoose(external), _step4; !(_step4 = _iterator4()).done;) {
            var item = _step4.value;
            var p = hexToPixel(item.hex, hexSize);
            for (var _iterator5 = _createForOfIteratorHelperLoose(item.edges), _step5; !(_step5 = _iterator5()).done;) {
              var ei = _step5.value;
              var a = corners[ei];
              var b = corners[(ei + 1) % 6];
              // Mild jagged offset on midpoint for hand-drawn barrier feel.
              var mx = (a.x + b.x) * 0.5 + (ei % 2 === 0 ? 1 : -1) * hexSize * 0.04;
              var my = (a.y + b.y) * 0.5 + (ei % 3 === 0 ? -1 : 1) * hexSize * 0.03;
              g.moveTo(p.x + a.x, p.y + a.y);
              g.lineTo(p.x + mx, p.y + my);
              g.lineTo(p.x + b.x, p.y + b.y);
              g.stroke();
            }
          }
        }
      }

      /**
       * Dirt-road texture along path hex centers (RTK10-inspired original).
       * Draws textured bed between consecutive road hexes + bright center guide.
       */
      function paintRoadTiles(g, roadHexes, hexSize, roads) {
        if (hexSize === void 0) {
          hexSize = WORLD_HEX_SIZE;
        }
        if (roads && roads.length > 0) {
          for (var _iterator6 = _createForOfIteratorHelperLoose(roads), _step6; !(_step6 = _iterator6()).done;) {
            var road = _step6.value;
            paintDirtRoadPath(g, road.hexes, hexSize);
          }
          return;
        }
        // Fallback: stamp tiles on each road hex.
        for (var _iterator7 = _createForOfIteratorHelperLoose(roadHexes), _step7; !(_step7 = _iterator7()).done;) {
          var h = _step7.value;
          paintDirtRoadStamp(g, hexToPixel(h, hexSize), hexSize, 0);
        }
      }
      function paintDirtRoadPath(g, hexes, hexSize) {
        if (hexes.length === 0) {
          return;
        }
        var pts = hexes.map(function (h) {
          return hexToPixel(h, hexSize);
        });
        // Wide dirt bed
        for (var pass = 0; pass < 2; pass += 1) {
          g.strokeColor = pass === 0 ? new Color(110, 84, 52, 230) : new Color(168, 132, 88, 245);
          g.lineWidth = pass === 0 ? hexSize * 0.55 : hexSize * 0.38;
          for (var i = 0; i < pts.length - 1; i += 1) {
            g.moveTo(pts[i].x, pts[i].y);
            g.lineTo(pts[i + 1].x, pts[i + 1].y);
            g.stroke();
          }
        }
        // Bright center guide (dashed)
        g.strokeColor = new Color(230, 210, 170, 220);
        g.lineWidth = Math.max(1.2, hexSize * 0.06);
        for (var _i2 = 0; _i2 < pts.length - 1; _i2 += 1) {
          var a = pts[_i2];
          var b = pts[_i2 + 1];
          var dx = b.x - a.x;
          var dy = b.y - a.y;
          var len = Math.sqrt(dx * dx + dy * dy) || 1;
          var steps = Math.max(2, Math.floor(len / (hexSize * 0.22)));
          for (var s = 0; s < steps; s += 2) {
            var t0 = s / steps;
            var t1 = Math.min(1, (s + 1) / steps);
            g.moveTo(a.x + dx * t0, a.y + dy * t0);
            g.lineTo(a.x + dx * t1, a.y + dy * t1);
            g.stroke();
          }
        }
        for (var _iterator8 = _createForOfIteratorHelperLoose(pts), _step8; !(_step8 = _iterator8()).done;) {
          var p = _step8.value;
          paintDirtRoadStamp(g, p, hexSize, 1);
        }
      }
      function paintDirtRoadStamp(g, p, hexSize, mode) {
        var half = hexSize * 0.22;
        g.fillColor = new Color(146, 112, 72, mode === 0 ? 245 : 180);
        g.roundRect(p.x - half * 1.1, p.y - half * 0.45, half * 2.2, half * 0.9, 2);
        g.fill();
        g.fillColor = new Color(190, 158, 110, 200);
        g.roundRect(p.x - half * 0.35, p.y - half * 0.12, half * 0.7, half * 0.24, 1);
        g.fill();
      }

      /** Fast sea fill: one rect covering hex bounds (avoids thousands of sea draw calls). */
      function paintSeaBackdrop(g, hexes, fill, hexSize, pad) {
        if (fill === void 0) {
          fill = SEA_FILL;
        }
        if (hexSize === void 0) {
          hexSize = WORLD_HEX_SIZE;
        }
        if (pad === void 0) {
          pad = 64;
        }
        if (hexes.length === 0) {
          return;
        }
        var minX = Number.POSITIVE_INFINITY;
        var maxX = Number.NEGATIVE_INFINITY;
        var minY = Number.POSITIVE_INFINITY;
        var maxY = Number.NEGATIVE_INFINITY;
        for (var _iterator9 = _createForOfIteratorHelperLoose(hexes), _step9; !(_step9 = _iterator9()).done;) {
          var h = _step9.value;
          var p = hexToPixel(h, hexSize);
          minX = Math.min(minX, p.x);
          maxX = Math.max(maxX, p.x);
          minY = Math.min(minY, p.y);
          maxY = Math.max(maxY, p.y);
        }
        g.fillColor = fill;
        g.rect(minX - pad, minY - pad, maxX - minX + pad * 2, maxY - minY + pad * 2);
        g.fill();
      }

      /** Sea cells that touch land — coastline ring for silhouette edge. */
      function coastalSeaHexes(seaHexes, landHexes) {
        var land = new Set(landHexes.map(hexKey));
        var out = [];
        for (var _iterator10 = _createForOfIteratorHelperLoose(seaHexes), _step10; !(_step10 = _iterator10()).done;) {
          var h = _step10.value;
          var touch = false;
          for (var _iterator11 = _createForOfIteratorHelperLoose(hexNeighbors(h)), _step11; !(_step11 = _iterator11()).done;) {
            var n = _step11.value;
            if (land.has(hexKey(n))) {
              touch = true;
              break;
            }
          }
          if (touch) {
            out.push(h);
          }
        }
        return out;
      }
      function buildCityRenderList(map, markers, config, playerFactionId, hexSize, fontSize) {
        if (hexSize === void 0) {
          hexSize = WORLD_HEX_SIZE;
        }
        if (fontSize === void 0) {
          fontSize = CITY_LABEL_FONT_DEFAULT;
        }
        var byCode = new Map(markers.map(function (m) {
          return [m.code, m];
        }));
        var list = [];
        for (var _iterator12 = _createForOfIteratorHelperLoose(map.territories), _step12; !(_step12 = _iterator12()).done;) {
          var t = _step12.value;
          var marker = byCode.get(t.cityCode);
          if (!marker || t.hexes.length === 0) {
            continue;
          }
          var kind = cityBorderKind(marker.factionId, playerFactionId);
          var border = cityBorderColor(config, kind);
          var center = averagePixel(t.hexes, hexSize);
          list.push({
            code: t.cityCode,
            name: marker.name,
            // Interior fill: raw faction / neutral orange (mahogany B3 fill removed).
            color: marker.color,
            factionId: marker.factionId,
            borderColor: border,
            hexes: t.hexes,
            center: center,
            labelPos: _extends({}, center)
          });
        }
        applyCityLabelLayout(list, playerFactionId, fontSize);
        return list;
      }

      /** Mutates labelPos so name plates do not overlap. */
      function applyCityLabelLayout(cities, playerFactionId, fontSize) {
        var bounds = boundsFromCityCenters(cities.map(function (c) {
          return c.center;
        }), fontSize);
        // Hex×2: larger pad + priority ordering keep plates clear around dense clusters.
        var pad = Math.max(8, Math.round(fontSize * 0.5));
        var placements = resolveCityLabelPlacements(cities.map(function (c) {
          return {
            code: c.code,
            name: c.name,
            center: c.center,
            priority: labelPriorityForBorder(cityBorderKind(c.factionId, playerFactionId))
          };
        }), fontSize, pad, bounds);
        var byCode = new Map(placements.map(function (p) {
          return [p.code, p];
        }));
        for (var _iterator13 = _createForOfIteratorHelperLoose(cities), _step13; !(_step13 = _iterator13()).done;) {
          var city = _step13.value;
          var p = byCode.get(city.code);
          if (p) {
            city.labelPos = {
              x: p.x,
              y: p.y
            };
          }
        }
      }

      /**
       * City territory fill overscale.
       * Slightly >1 closes AA seams between opaque hexes so one city reads as a single blob.
       * Keep fill opaque (CITY_FILL_ALPHA=255): semi-transparent fills darken on overlap and
       * look like an internal hex lattice even when stroke is null.
       */
      var CITY_FILL_SCALE = exports('CITY_FILL_SCALE', 1.08);
      /** Opaque city fill — overlaps must not composite into a grid. */
      var CITY_FILL_ALPHA = exports('CITY_FILL_ALPHA', 255);

      /**
       * Paint hex fills/strokes.
       * Prefer paintClusterOutline for city borders — full hex stroke draws internal edges too.
       * Default fillScale is exact size; city blobs pass CITY_FILL_SCALE.
       */
      function paintTerritoryHexes(g, hexes, fill, stroke, hexSize, lineWidth, fillScale) {
        if (hexSize === void 0) {
          hexSize = WORLD_HEX_SIZE;
        }
        if (lineWidth === void 0) {
          lineWidth = 1.5;
        }
        if (fillScale === void 0) {
          fillScale = 1;
        }
        var fillCorners = hexCornerOffsets(hexSize * fillScale);
        var strokeCorners = hexCornerOffsets(hexSize);
        for (var _iterator14 = _createForOfIteratorHelperLoose(hexes), _step14; !(_step14 = _iterator14()).done;) {
          var h = _step14.value;
          var p = hexToPixel(h, hexSize);
          if (fill) {
            g.fillColor = fill;
            g.moveTo(p.x + fillCorners[0].x, p.y + fillCorners[0].y);
            for (var i = 1; i < fillCorners.length; i += 1) {
              g.lineTo(p.x + fillCorners[i].x, p.y + fillCorners[i].y);
            }
            g.close();
            g.fill();
          }
          if (stroke) {
            g.strokeColor = stroke;
            g.lineWidth = lineWidth;
            g.moveTo(p.x + strokeCorners[0].x, p.y + strokeCorners[0].y);
            for (var _i3 = 1; _i3 < strokeCorners.length; _i3 += 1) {
              g.lineTo(p.x + strokeCorners[_i3].x, p.y + strokeCorners[_i3].y);
            }
            g.close();
            g.stroke();
          }
        }
      }

      /**
       * B3 Fantasy UI Box silver filigree silhouette:
       * bright silver → recessed steel → bright silver (replaces legacy W/B/W).
       * Defaults match ui_map.json fantasyBox / Rtk14UiTheme.
       */
      var CLUSTER_OUTLINE_TRIPLE = exports('CLUSTER_OUTLINE_TRIPLE', [{
        color: hexColorToColor(DEFAULT_FANTASY_BOX.borderOuter, 255),
        lineWidth: 6.5
      }, {
        color: hexColorToColor(DEFAULT_FANTASY_BOX.borderMid, 255),
        lineWidth: 3.8
      }, {
        color: hexColorToColor(DEFAULT_FANTASY_BOX.borderInner, 255),
        lineWidth: 1.6
      }]);

      /** Selected city — brighter / thicker silver rim emphasis. */
      var CLUSTER_OUTLINE_SELECTED = exports('CLUSTER_OUTLINE_SELECTED', [{
        color: hexColorToColor(DEFAULT_FANTASY_BOX.selectedOuter, 255),
        lineWidth: 8.2
      }, {
        color: hexColorToColor(DEFAULT_FANTASY_BOX.selectedMid, 255),
        lineWidth: 4.6
      }, {
        color: hexColorToColor(DEFAULT_FANTASY_BOX.selectedInner, 255),
        lineWidth: 2.2
      }]);

      /** Build silver triple layers from fantasyBox tokens (runtime override). */
      function clusterOutlineFromTokens(tokens, selected) {
        if (selected === void 0) {
          selected = false;
        }
        if (selected) {
          return [{
            color: hexColorToColor(tokens.selectedOuter, 255),
            lineWidth: 8.2
          }, {
            color: hexColorToColor(tokens.selectedMid, 255),
            lineWidth: 4.6
          }, {
            color: hexColorToColor(tokens.selectedInner, 255),
            lineWidth: 2.2
          }];
        }
        return [{
          color: hexColorToColor(tokens.borderOuter, 255),
          lineWidth: 6.5
        }, {
          color: hexColorToColor(tokens.borderMid, 255),
          lineWidth: 3.8
        }, {
          color: hexColorToColor(tokens.borderInner, 255),
          lineWidth: 1.6
        }];
      }

      /**
       * Stroke only geometric edges that leave the cluster (city–city / coast).
       * Uses externalClusterEdges (y-up neighbor→edge remap) — shared same-city edges
       * are never stroked. Do NOT stroke full hex polygons here.
       */
      function paintClusterOutline(g, hexes, stroke, hexSize, lineWidth) {
        if (hexSize === void 0) {
          hexSize = WORLD_HEX_SIZE;
        }
        if (lineWidth === void 0) {
          lineWidth = 3.2;
        }
        var corners = hexCornerOffsets(hexSize);
        var external = externalClusterEdges(hexes);
        g.strokeColor = stroke;
        g.lineWidth = lineWidth;
        for (var _iterator15 = _createForOfIteratorHelperLoose(external), _step15; !(_step15 = _iterator15()).done;) {
          var item = _step15.value;
          var p = hexToPixel(item.hex, hexSize);
          for (var _iterator16 = _createForOfIteratorHelperLoose(item.edges), _step16; !(_step16 = _iterator16()).done;) {
            var ei = _step16.value;
            var a = corners[ei];
            var b = corners[(ei + 1) % 6];
            g.moveTo(p.x + a.x, p.y + a.y);
            g.lineTo(p.x + b.x, p.y + b.y);
            g.stroke();
          }
        }
      }

      /**
       * Triple silver external outline for every city (ownership color stays on labels).
       * Draws thick→thin so the recessed mid ring reads as B3 metal filigree.
       */
      function paintClusterOutlineTriple(g, hexes, hexSize, layers) {
        if (hexSize === void 0) {
          hexSize = WORLD_HEX_SIZE;
        }
        if (layers === void 0) {
          layers = CLUSTER_OUTLINE_TRIPLE;
        }
        for (var _iterator17 = _createForOfIteratorHelperLoose(layers), _step17; !(_step17 = _iterator17()).done;) {
          var layer = _step17.value;
          paintClusterOutline(g, hexes, layer.color, hexSize, layer.lineWidth);
        }
      }

      /**
       * Fill city territory as one blob; B3 silver silhouette on exterior only.
       * Alias: paintCityCluster.
       */
      function paintCityTerritory(g, city, fillAlpha, hexSize) {
        if (fillAlpha === void 0) {
          fillAlpha = CITY_FILL_ALPHA;
        }
        if (hexSize === void 0) {
          hexSize = WORLD_HEX_SIZE;
        }
        paintCityCluster(g, city.hexes, city.color, fillAlpha, hexSize, city.borderColor);
      }

      /**
       * One-city render: opaque faction/neutral fill (no per-hex stroke) + silver triple
       * exterior outline + soft ownership accent. Corner ornaments are painted globally
       * via paintCityCornerOrnaments so shared vertices never double-draw.
       */
      function paintCityCluster(g, hexes, colorHex, fillAlpha, hexSize, ownershipBorderHex) {
        if (fillAlpha === void 0) {
          fillAlpha = CITY_FILL_ALPHA;
        }
        if (hexSize === void 0) {
          hexSize = WORLD_HEX_SIZE;
        }
        var fill = hexColorToColor(colorHex, fillAlpha);
        // Fill only — never pass a stroke (full hex stroke = internal grid).
        paintTerritoryHexes(g, hexes, fill, null, hexSize, 1.5, CITY_FILL_SCALE);
        paintClusterOutlineTriple(g, hexes, hexSize);
        if (ownershipBorderHex) {
          // Soft ownership ring — weaker than silver filigree so B3 rim stays primary.
          paintClusterOutline(g, hexes, hexColorToColor(ownershipBorderHex, 90), hexSize, 4.2);
          paintClusterOutline(g, hexes, hexColorToColor(ownershipBorderHex, 170), hexSize, 2.0);
        }
      }

      /** B3-style silver filigree diamond at a hex corner (Graphics, no PNG stretch). */
      function paintSilverCornerOrnament(g, x, y, size) {
        if (size === void 0) {
          size = HEX_ORNAMENT_SIZE;
        }
        var s = size;
        g.fillColor = hexColorToColor(DEFAULT_FANTASY_BOX.borderOuter, 230);
        g.moveTo(x, y + s);
        g.lineTo(x + s * 0.72, y);
        g.lineTo(x, y - s);
        g.lineTo(x - s * 0.72, y);
        g.close();
        g.fill();
        g.strokeColor = hexColorToColor(DEFAULT_FANTASY_BOX.borderMid, 255);
        g.lineWidth = 1.6;
        g.moveTo(x, y + s * 0.72);
        g.lineTo(x + s * 0.5, y);
        g.lineTo(x, y - s * 0.72);
        g.lineTo(x - s * 0.5, y);
        g.close();
        g.stroke();
        g.fillColor = hexColorToColor(DEFAULT_FANTASY_BOX.borderInner, 255);
        g.circle(x, y, s * 0.22);
        g.fill();
        g.strokeColor = hexColorToColor(DEFAULT_FANTASY_BOX.borderOuter, 200);
        g.lineWidth = 1.1;
        g.moveTo(x - s * 0.45, y);
        g.lineTo(x + s * 0.45, y);
        g.stroke();
        g.moveTo(x, y - s * 0.45);
        g.lineTo(x, y + s * 0.45);
        g.stroke();
      }

      /** Draw deconflicted silver corner ornaments for every city cluster. */
      function paintCityCornerOrnaments(g, cities, hexSize, minDist) {
        if (hexSize === void 0) {
          hexSize = WORLD_HEX_SIZE;
        }
        if (minDist === void 0) {
          minDist = HEX_ORNAMENT_MIN_DIST;
        }
        var points = selectNonOverlappingCityOrnaments(cities, hexSize, minDist);
        for (var _iterator18 = _createForOfIteratorHelperLoose(points), _step18; !(_step18 = _iterator18()).done;) {
          var p = _step18.value;
          paintSilverCornerOrnament(g, p.x, p.y);
        }
      }
      /**
       * Draw all city name plates into one LabelLayer Graphics node
       * (avoids per-label UITransform clipping + keeps map hits free).
       */
      function paintCityNamePlates(g, cities, plateBg, fontSize) {
        g.clear();
        for (var _iterator19 = _createForOfIteratorHelperLoose(cities), _step19; !(_step19 = _iterator19()).done;) {
          var city = _step19.value;
          var _cityNamePlateSize = cityNamePlateSize(city.name, fontSize),
            width = _cityNamePlateSize.width,
            height = _cityNamePlateSize.height;
          var rx = city.labelPos.x - width / 2;
          var ry = city.labelPos.y - height / 2;
          var radius = Math.min(7, height / 2);
          // Soft drop shadow
          g.fillColor = new Color(10, 8, 4, 90);
          g.roundRect(rx + 1.5, ry - 1.5, width, height, radius);
          g.fill();
          // Parchment plate
          g.fillColor = hexColorToColor(plateBg, 240);
          g.roundRect(rx, ry, width, height, radius);
          g.fill();
          // Gold trim (original chrome — not KOEI sprites)
          g.strokeColor = new Color(201, 162, 39, 230);
          g.lineWidth = 1.6;
          g.roundRect(rx, ry, width, height, radius);
          g.stroke();
          g.strokeColor = new Color(26, 18, 8, 90);
          g.lineWidth = 0.8;
          g.roundRect(rx + 1.5, ry + 1.5, width - 3, height - 3, Math.max(2, radius - 1));
          g.stroke();
        }
      }

      /**
       * City name Label on LabelLayer — independent from hex Graphics.
       * HIT is tiny (SceneUiUtil pattern) so map pan/select is not blocked.
       */
      function ensureCityLabel(parent, city, style) {
        var _style$fontSize;
        var fontSize = (_style$fontSize = style.fontSize) != null ? _style$fontSize : CITY_LABEL_FONT_DEFAULT;
        var name = "CityName_" + city.code;
        var node = parent.getChildByName(name);
        if (!node) {
          node = new Node(name);
          parent.addChild(node);
        }
        node.layer = Layers.Enum.UI_2D;
        node.setPosition(city.labelPos.x, city.labelPos.y, 0);
        var ut = node.getComponent(UITransform);
        if (!ut) {
          ut = node.addComponent(UITransform);
        }
        // Tiny hit box so the Label does not steal map pan / city select.
        ut.setContentSize(2, 2);
        var label = node.getComponent(Label);
        if (!label) {
          label = node.addComponent(Label);
        }
        label.string = city.name;
        label.fontSize = fontSize;
        label.color = hexColorToColor(style.textColor, 255);
        label.horizontalAlign = Label.HorizontalAlign.CENTER;
        label.verticalAlign = Label.VerticalAlign.CENTER;
        label.overflow = Label.Overflow.NONE;
        return label;
      }
      function hexColorToColor(hex, alpha) {
        if (alpha === void 0) {
          alpha = 255;
        }
        var raw = hex.replace('#', '');
        var n = parseInt(raw, 16);
        return new Color(n >> 16 & 255, n >> 8 & 255, n & 255, alpha);
      }
      function lookupCityAtPixel(map, localX, localY, hexSize) {
        var _map$hexToCity$get;
        if (hexSize === void 0) {
          hexSize = WORLD_HEX_SIZE;
        }
        var h = pixelToHex(localX, localY, hexSize);
        return (_map$hexToCity$get = map.hexToCity.get(hexKey(h))) != null ? _map$hexToCity$get : null;
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/WorldId.ts", ['cc'], function (exports) {
  var cclegacy;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
    }],
    execute: function () {
      cclegacy._RF.push({}, "11111ERERFBEYEREREREREC", "WorldId", undefined);
      /**
       * Numeric world ids only. Display names and playable flags live in worlds.json.
       */
      var WorldId = exports('WorldId', /*#__PURE__*/function (WorldId) {
        WorldId[WorldId["History"] = 1] = "History";
        WorldId[WorldId["Myth"] = 2] = "Myth";
        WorldId[WorldId["Fantasy"] = 3] = "Fantasy";
        WorldId[WorldId["Modern"] = 4] = "Modern";
        return WorldId;
      }({}));
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/worldRules.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './WorldId.ts', './JsonRepository.ts'], function (exports) {
  var _asyncToGenerator, _regeneratorRuntime, _createForOfIteratorHelperLoose, cclegacy, WorldId, loadJson;
  return {
    setters: [function (module) {
      _asyncToGenerator = module.asyncToGenerator;
      _regeneratorRuntime = module.regeneratorRuntime;
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
    }, function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      WorldId = module.WorldId;
    }, function (module) {
      loadJson = module.loadJson;
    }],
    execute: function () {
      exports({
        loadWorldRules: loadWorldRules,
        resetWorldRulesCache: resetWorldRulesCache,
        resolveCityWorld: resolveCityWorld,
        resolveGeneralWorld: resolveGeneralWorld,
        resolveOrigin: resolveOrigin
      });
      cclegacy._RF.push({}, "d88606ueuBL8pVvz9P02QmX", "worldRules", undefined);
      var rules = null;
      function loadWorldRules() {
        return _loadWorldRules.apply(this, arguments);
      }
      function _loadWorldRules() {
        _loadWorldRules = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee() {
          return _regeneratorRuntime().wrap(function _callee$(_context) {
            while (1) switch (_context.prev = _context.next) {
              case 0:
                if (!rules) {
                  _context.next = 2;
                  break;
                }
                return _context.abrupt("return", rules);
              case 2:
                _context.next = 4;
                return loadJson('world_rules.json');
              case 4:
                rules = _context.sent;
                return _context.abrupt("return", rules);
              case 6:
              case "end":
                return _context.stop();
            }
          }, _callee);
        }));
        return _loadWorldRules.apply(this, arguments);
      }
      function resetWorldRulesCache() {
        rules = null;
      }
      function resolveGeneralWorld(raw, config) {
        for (var _iterator = _createForOfIteratorHelperLoose(config.generalWorldPriority), _step; !(_step = _iterator()).done;) {
          var rule = _step.value;
          var value = raw[rule.field];
          if (typeof value === 'string' && value.length > 0) {
            return rule.world;
          }
        }
        return config.defaultGeneralWorld;
      }
      function resolveCityWorld(cityCode, config) {
        var prefix = cityCode.split('-')[0];
        var world = config.cityCodePrefix[prefix];
        if (world === undefined) {
          return WorldId.History;
        }
        return world;
      }
      function resolveOrigin(raw, world, config, unknownOrigin) {
        var field = config.originFieldByWorld[String(world)];
        if (field) {
          var value = raw[field];
          if (typeof value === 'string' && value.length > 0) {
            return value;
          }
        }
        return unknownOrigin;
      }
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/WorldSelectLogic.ts", ['cc', './EventBus.ts', './WorldId.ts', './WorldCatalog.ts'], function (exports) {
  var cclegacy, EventBus, GameEvents, WorldId, playableWorlds;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      EventBus = module.EventBus;
      GameEvents = module.GameEvents;
    }, function (module) {
      WorldId = module.WorldId;
    }, function (module) {
      playableWorlds = module.playableWorlds;
    }],
    execute: function () {
      cclegacy._RF.push({}, "11111ERERFBEYEREREREREE", "WorldSelectLogic", undefined);
      /**
       * UI-free world select.
       * phase world = highlight only; phase mode = allow confirm / continue emit.
       * World click never starts a campaign.
       */
      var WorldSelectLogic = exports('WorldSelectLogic', /*#__PURE__*/function () {
        function WorldSelectLogic() {
          this.selectedWorld = null;
          this.worlds = [];
          this.phase = 'world';
        }
        var _proto = WorldSelectLogic.prototype;
        _proto.setWorldDefs = function setWorldDefs(worlds) {
          this.worlds = worlds;
        };
        _proto.getPhase = function getPhase() {
          return this.phase;
        };
        _proto.listButtons = function listButtons() {
          return playableWorlds(this.worlds).map(function (w) {
            return {
              world: w.id,
              label: w.name
            };
          });
        };
        _proto.includesModernWorld = function includesModernWorld() {
          return this.listButtons().some(function (b) {
            return b.world === WorldId.Modern;
          });
        }

        /** Highlight / remember choice only — does not emit or change phase. */;
        _proto.selectWorld = function selectWorld(world) {
          var allowed = playableWorlds(this.worlds).some(function (w) {
            return w.id === world;
          });
          if (!allowed) {
            return;
          }
          this.selectedWorld = world;
        }

        /**
         * Enter mode phase (새로 시작하기 / 로드).
         * Requires a selected playable world.
         */;
        _proto.goModePhase = function goModePhase() {
          var _this = this;
          if (this.selectedWorld == null) {
            return false;
          }
          var allowed = playableWorlds(this.worlds).some(function (w) {
            return w.id === _this.selectedWorld;
          });
          if (!allowed) {
            return false;
          }
          this.phase = 'mode';
          return true;
        }

        /** Return to world pick; keeps current highlight. */;
        _proto.backToWorldPhase = function backToWorldPhase() {
          this.phase = 'world';
        }

        /**
         * Emit WorldSelected only in mode phase with a valid selection.
         * @returns true when emit happened
         */;
        _proto.confirmSelection = function confirmSelection() {
          var _this2 = this;
          if (this.phase !== 'mode') {
            return false;
          }
          if (this.selectedWorld == null) {
            return false;
          }
          var allowed = playableWorlds(this.worlds).some(function (w) {
            return w.id === _this2.selectedWorld;
          });
          if (!allowed) {
            return false;
          }
          EventBus.emit(GameEvents.WorldSelected, this.selectedWorld);
          return true;
        };
        _proto.getSelectedWorld = function getSelectedWorld() {
          return this.selectedWorld;
        };
        _proto.getWorldLabel = function getWorldLabel(world) {
          var _this$worlds$find$nam, _this$worlds$find;
          return (_this$worlds$find$nam = (_this$worlds$find = this.worlds.find(function (w) {
            return w.id === world;
          })) == null ? void 0 : _this$worlds$find.name) != null ? _this$worlds$find$nam : '';
        };
        return WorldSelectLogic;
      }());
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/WorldSelectScene.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './EventBus.ts', './GameBootstrap.ts', './WorldId.ts', './UiStrings.ts', './WorldCatalog.ts', './SaveManager.ts', './SceneUiUtil.ts', './InfoBoxText.ts', './Rtk14HudBuilder.ts', './Rtk14UiTheme.ts', './Rtk14UiTextures.ts', './WorldSelectLogic.ts'], function (exports) {
  var _applyDecoratedDescriptor, _inheritsLoose, _createForOfIteratorHelperLoose, _initializerDefineProperty, _assertThisInitialized, _asyncToGenerator, _regeneratorRuntime, cclegacy, _decorator, Node, Label, director, Director, Layers, UITransform, Graphics, Component, Color, EventBus, GameEvents, GameBootstrap, WorldId, loadUiStrings, loadWorldCatalog, SaveManager, ensureLabel, ensurePanelButton, ensureCanvasCamera, resolveUiTextInset, UI_TEXT_INSET, infoBoxLabelLayout, styleMenuSlatButton, paintParchmentPanel, applyGoldLabel, applyInkLabel, rtkColor, RTK14, applyFantasyBox, clearNodeGraphics, preloadRtk14UiTextures, WorldSelectLogic;
  return {
    setters: [function (module) {
      _applyDecoratedDescriptor = module.applyDecoratedDescriptor;
      _inheritsLoose = module.inheritsLoose;
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
      _initializerDefineProperty = module.initializerDefineProperty;
      _assertThisInitialized = module.assertThisInitialized;
      _asyncToGenerator = module.asyncToGenerator;
      _regeneratorRuntime = module.regeneratorRuntime;
    }, function (module) {
      cclegacy = module.cclegacy;
      _decorator = module._decorator;
      Node = module.Node;
      Label = module.Label;
      director = module.director;
      Director = module.Director;
      Layers = module.Layers;
      UITransform = module.UITransform;
      Graphics = module.Graphics;
      Component = module.Component;
      Color = module.Color;
    }, function (module) {
      EventBus = module.EventBus;
      GameEvents = module.GameEvents;
    }, function (module) {
      GameBootstrap = module.GameBootstrap;
    }, function (module) {
      WorldId = module.WorldId;
    }, function (module) {
      loadUiStrings = module.loadUiStrings;
    }, function (module) {
      loadWorldCatalog = module.loadWorldCatalog;
    }, function (module) {
      SaveManager = module.SaveManager;
    }, function (module) {
      ensureLabel = module.ensureLabel;
      ensurePanelButton = module.ensurePanelButton;
      ensureCanvasCamera = module.ensureCanvasCamera;
    }, function (module) {
      resolveUiTextInset = module.resolveUiTextInset;
      UI_TEXT_INSET = module.UI_TEXT_INSET;
      infoBoxLabelLayout = module.infoBoxLabelLayout;
    }, function (module) {
      styleMenuSlatButton = module.styleMenuSlatButton;
    }, function (module) {
      paintParchmentPanel = module.paintParchmentPanel;
      applyGoldLabel = module.applyGoldLabel;
      applyInkLabel = module.applyInkLabel;
      rtkColor = module.rtkColor;
      RTK14 = module.RTK14;
    }, function (module) {
      applyFantasyBox = module.applyFantasyBox;
      clearNodeGraphics = module.clearNodeGraphics;
      preloadRtk14UiTextures = module.preloadRtk14UiTextures;
    }, function (module) {
      WorldSelectLogic = module.WorldSelectLogic;
    }],
    execute: function () {
      var _dec, _dec2, _dec3, _dec4, _class, _class2, _descriptor, _descriptor2, _descriptor3;
      cclegacy._RF.push({}, "11111ERERFBEYERERERERED", "WorldSelectScene", undefined);
      var ccclass = _decorator.ccclass,
        property = _decorator.property;
      var TITLE_PLATE_W = 420;
      var TITLE_PLATE_H = 72;
      var PANEL_W = 520;
      var PANEL_H = 480;
      var BTN_W = 360;
      var BTN_H = 48;

      /** Fixed world → button name (no index/closure confusion). */
      var WORLD_BUTTONS = [{
        world: WorldId.History,
        name: 'WorldButton_History'
      }, {
        world: WorldId.Myth,
        name: 'WorldButton_Myth'
      }, {
        world: WorldId.Fantasy,
        name: 'WorldButton_Fantasy'
      }];

      /**
       * 2-step start screen:
       * 1) world — pick History/Myth/Fantasy (never loads Map)
       * 2) mode — 새로 시작하기 / 로드 / 뒤로
       */
      var WorldSelectScene = exports('WorldSelectScene', (_dec = ccclass('WorldSelectScene'), _dec2 = property(Node), _dec3 = property(Label), _dec4 = property(Label), _dec(_class = (_class2 = /*#__PURE__*/function (_Component) {
        _inheritsLoose(WorldSelectScene, _Component);
        function WorldSelectScene() {
          var _this;
          for (var _len = arguments.length, args = new Array(_len), _key = 0; _key < _len; _key++) {
            args[_key] = arguments[_key];
          }
          _this = _Component.call.apply(_Component, [this].concat(args)) || this;
          _initializerDefineProperty(_this, "buttonRoot", _descriptor, _assertThisInitialized(_this));
          _initializerDefineProperty(_this, "titleLabel", _descriptor2, _assertThisInitialized(_this));
          _initializerDefineProperty(_this, "statusLabel", _descriptor3, _assertThisInitialized(_this));
          _this.logic = new WorldSelectLogic();
          _this.selectedPrefix = '선택: ';
          _this.helpLabel = null;
          _this.selectPanel = null;
          _this.confirmLabel = '새로 시작하기';
          _this.confirmNeedSelect = '세계를 먼저 선택하십시오.';
          _this.continueLabel = '로드';
          _this.continueMissing = '불러올 저장 데이터가 없습니다.';
          _this.nextLabel = '다음';
          _this.backLabel = '뒤로';
          _this.hasAutosave = false;
          /** Pressed node must match release target. */
          _this.pressedNode = null;
          /** Per-node last fire time to collapse TOUCH_END + MOUSE_UP. */
          _this.lastFireAt = new Map();
          return _this;
        }
        var _proto = WorldSelectScene.prototype;
        _proto.onLoad = /*#__PURE__*/function () {
          var _onLoad = _asyncToGenerator( /*#__PURE__*/_regeneratorRuntime().mark(function _callee() {
            var _ref, _strings$worldSelect$, _strings$worldSelect$2, _ref2, _strings$worldSelect$3, _strings$worldSelect$4;
            var _yield$Promise$all, worlds, strings, _strings$worldSelect$5, _strings$worldSelect$6, _GameBootstrap$saveMa, saves;
            return _regeneratorRuntime().wrap(function _callee$(_context) {
              while (1) switch (_context.prev = _context.next) {
                case 0:
                  this.node.layer = Layers.Enum.UI_2D;
                  ensureCanvasCamera(this.node, new Color(28, 34, 48, 255));
                  GameBootstrap.resetOpenGuard();
                  _context.next = 5;
                  return preloadRtk14UiTextures();
                case 5:
                  this.buildDecoratedChrome();
                  _context.next = 8;
                  return Promise.all([loadWorldCatalog(), loadUiStrings()]);
                case 8:
                  _yield$Promise$all = _context.sent;
                  worlds = _yield$Promise$all[0];
                  strings = _yield$Promise$all[1];
                  this.logic.setWorldDefs(worlds);
                  this.selectedPrefix = strings.worldSelect.selectedPrefix;
                  this.confirmLabel = (_ref = (_strings$worldSelect$ = strings.worldSelect.newGame) != null ? _strings$worldSelect$ : strings.worldSelect.confirm) != null ? _ref : '새로 시작하기';
                  this.confirmNeedSelect = (_strings$worldSelect$2 = strings.worldSelect.confirmNeedSelect) != null ? _strings$worldSelect$2 : '세계를 먼저 선택하십시오.';
                  this.continueLabel = (_ref2 = (_strings$worldSelect$3 = strings.worldSelect.load) != null ? _strings$worldSelect$3 : strings.worldSelect["continue"]) != null ? _ref2 : '로드';
                  this.continueMissing = (_strings$worldSelect$4 = strings.worldSelect.continueMissing) != null ? _strings$worldSelect$4 : '불러올 저장 데이터가 없습니다.';
                  if (this.titleLabel) {
                    this.titleLabel.string = (_strings$worldSelect$5 = strings.worldSelect.title) != null ? _strings$worldSelect$5 : '세계 선택';
                  }
                  if (this.helpLabel) {
                    this.helpLabel.string = (_strings$worldSelect$6 = strings.worldSelect.help) != null ? _strings$worldSelect$6 : '1) 세계를 고릅니다. 2) [다음] 후 [새로 시작하기] 또는 [로드].';
                  }
                  _context.prev = 19;
                  if (!((_GameBootstrap$saveMa = GameBootstrap.saveManager) != null)) {
                    _context.next = 24;
                    break;
                  }
                  _context.t0 = _GameBootstrap$saveMa;
                  _context.next = 27;
                  break;
                case 24:
                  _context.next = 26;
                  return SaveManager.createPersistent();
                case 26:
                  _context.t0 = _context.sent;
                case 27:
                  saves = _context.t0;
                  _context.next = 30;
                  return saves.ensureConfig();
                case 30:
                  this.hasAutosave = saves.hasAutosave();
                  GameBootstrap.saveManager = saves;
                  _context.next = 37;
                  break;
                case 34:
                  _context.prev = 34;
                  _context.t1 = _context["catch"](19);
                  this.hasAutosave = false;
                case 37:
                  this.logic.backToWorldPhase();
                  this.renderPhase();
                case 39:
                case "end":
                  return _context.stop();
              }
            }, _callee, this, [[19, 34]]);
          }));
          function onLoad() {
            return _onLoad.apply(this, arguments);
          }
          return onLoad;
        }();
        _proto.ensureChild = function ensureChild(name) {
          var child = this.node.getChildByName(name);
          if (!child) {
            child = new Node(name);
            this.node.addChild(child);
          }
          return child;
        };
        _proto.clearButtonRoot = function clearButtonRoot() {
          var root = this.buttonRoot;
          if (!root || !root.isValid) {
            return;
          }
          var kids = [].concat(root.children);
          for (var _iterator = _createForOfIteratorHelperLoose(kids), _step; !(_step = _iterator()).done;) {
            var c = _step.value;
            c.removeFromParent();
            c.destroy();
          }
          this.pressedNode = null;
          this.lastFireAt.clear();
        };
        _proto.buildDecoratedChrome = function buildDecoratedChrome() {
          var titlePlate = this.ensureChild('TitlePlate');
          titlePlate.layer = Layers.Enum.UI_2D;
          titlePlate.setPosition(0, 260, 0);
          var titleUt = titlePlate.getComponent(UITransform);
          if (!titleUt) {
            titleUt = titlePlate.addComponent(UITransform);
          }
          titleUt.setContentSize(TITLE_PLATE_W, TITLE_PLATE_H);
          var titleOk = applyFantasyBox(titlePlate, TITLE_PLATE_W, TITLE_PLATE_H, 'select', 'TexBg', 0);
          if (!titleOk) {
            var _titlePlate$getCompon;
            var g = (_titlePlate$getCompon = titlePlate.getComponent(Graphics)) != null ? _titlePlate$getCompon : titlePlate.addComponent(Graphics);
            paintParchmentPanel(g, TITLE_PLATE_W, TITLE_PLATE_H, {
              fillAlpha: 240,
              radius: 10,
              lineWidth: 3
            });
          } else {
            clearNodeGraphics(titlePlate);
          }
          if (!this.titleLabel) {
            this.titleLabel = ensureLabel(titlePlate, 'Title', '세계 선택', 0, 36);
          } else if (this.titleLabel.node.parent !== titlePlate) {
            titlePlate.addChild(this.titleLabel.node);
          }
          var titlePad = resolveUiTextInset(TITLE_PLATE_W, TITLE_PLATE_H, UI_TEXT_INSET);
          var titleLayout = infoBoxLabelLayout(TITLE_PLATE_W, TITLE_PLATE_H, {
            padding: titlePad
          });
          this.titleLabel.node.setPosition(0, 0, 0);
          this.titleLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
          this.titleLabel.verticalAlign = Label.VerticalAlign.CENTER;
          this.titleLabel.overflow = Label.Overflow.NONE;
          applyGoldLabel(this.titleLabel, 36);
          var tLut = this.titleLabel.node.getComponent(UITransform);
          if (tLut) {
            tLut.setContentSize(titleLayout.w, Math.max(28, TITLE_PLATE_H - titlePad * 2));
            tLut.setAnchorPoint(0.5, 0.5);
          }
          this.titleLabel.node.setSiblingIndex(titlePlate.children.length - 1);
          this.selectPanel = this.ensureChild('SelectPanel');
          this.selectPanel.layer = Layers.Enum.UI_2D;
          this.selectPanel.setPosition(0, -10, 0);
          var panelUt = this.selectPanel.getComponent(UITransform);
          if (!panelUt) {
            panelUt = this.selectPanel.addComponent(UITransform);
          }
          panelUt.setContentSize(PANEL_W, PANEL_H);
          var panelOk = applyFantasyBox(this.selectPanel, PANEL_W, PANEL_H, 'normal', 'TexBg', 0);
          if (!panelOk) {
            var _this$selectPanel$get;
            var _g = (_this$selectPanel$get = this.selectPanel.getComponent(Graphics)) != null ? _this$selectPanel$get : this.selectPanel.addComponent(Graphics);
            paintParchmentPanel(_g, PANEL_W, PANEL_H, {
              fillAlpha: 230,
              radius: 12,
              lineWidth: 3
            });
          } else {
            clearNodeGraphics(this.selectPanel);
          }

          // Strip legacy buttons that lived inside the panel (clipped / wrong hits).
          for (var _i = 0, _arr = ['ConfirmWorldButton', 'ContinueButton', 'ButtonRoot', 'NextButton', 'BackButton']; _i < _arr.length; _i++) {
            var legacyName = _arr[_i];
            var legacy = this.selectPanel.getChildByName(legacyName);
            if (legacy) {
              if (this.buttonRoot === legacy) {
                this.buttonRoot = null;
              }
              legacy.removeFromParent();
              legacy.destroy();
            }
          }
          if (!this.buttonRoot || !this.buttonRoot.isValid) {
            this.buttonRoot = this.ensureChild('ButtonRoot');
          }
          if (this.buttonRoot.parent !== this.node) {
            this.node.addChild(this.buttonRoot);
          }
          this.buttonRoot.layer = Layers.Enum.UI_2D;
          this.buttonRoot.setPosition(0, 20, 0);
          var btnRootUt = this.buttonRoot.getComponent(UITransform);
          if (!btnRootUt) {
            btnRootUt = this.buttonRoot.addComponent(UITransform);
          }
          // Hit box only as wide as buttons — avoid swallowing wrong-row clicks.
          btnRootUt.setContentSize(BTN_W + 20, 360);
          var panelPad = resolveUiTextInset(PANEL_W, PANEL_H, UI_TEXT_INSET);
          if (!this.statusLabel) {
            this.statusLabel = ensureLabel(this.node, 'Status', '세계를 선택하세요', 0, 16);
          } else if (this.statusLabel.node.parent !== this.node) {
            this.node.addChild(this.statusLabel.node);
          }
          this.statusLabel.node.setPosition(0, 200, 0);
          this.statusLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
          this.statusLabel.verticalAlign = Label.VerticalAlign.CENTER;
          this.statusLabel.overflow = Label.Overflow.NONE;
          applyInkLabel(this.statusLabel, 16);
          var sUt = this.statusLabel.node.getComponent(UITransform);
          if (sUt) {
            sUt.setContentSize(PANEL_W - panelPad * 2, 28);
            sUt.setAnchorPoint(0.5, 0.5);
          }
          this.helpLabel = ensureLabel(this.node, 'Help', '', 0, 13);
          this.helpLabel.node.setPosition(0, -270, 0);
          this.helpLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
          this.helpLabel.verticalAlign = Label.VerticalAlign.CENTER;
          this.helpLabel.overflow = Label.Overflow.CLAMP;
          applyInkLabel(this.helpLabel, 13);
          this.helpLabel.color = rtkColor(RTK14.ink, 200);
          var hUt = this.helpLabel.node.getComponent(UITransform);
          if (hUt) {
            hUt.setContentSize(PANEL_W - 40, 44);
            hUt.setAnchorPoint(0.5, 0.5);
          }
          this.statusLabel.node.setSiblingIndex(this.node.children.length - 1);
          this.buttonRoot.setSiblingIndex(this.node.children.length - 1);
          this.helpLabel.node.setSiblingIndex(this.node.children.length - 1);
        }

        /** Rebuild buttons for current logic phase. */;
        _proto.renderPhase = function renderPhase() {
          var _this$buttonRoot;
          this.clearButtonRoot();
          if (this.logic.getPhase() === 'mode') {
            this.buildModeButtons();
          } else {
            this.buildWorldPhaseButtons();
          }
          (_this$buttonRoot = this.buttonRoot) == null || _this$buttonRoot.setSiblingIndex(this.node.children.length - 1);
        };
        _proto.buildWorldPhaseButtons = function buildWorldPhaseButtons() {
          var _this$buttonRoot2,
            _this2 = this;
          var root = (_this$buttonRoot2 = this.buttonRoot) != null ? _this$buttonRoot2 : this.node;
          var specs = this.logic.listButtons();
          var selected = this.logic.getSelectedWorld();
          WORLD_BUTTONS.forEach(function (fixed, index) {
            var spec = specs.find(function (s) {
              return s.world === fixed.world;
            });
            if (!spec) {
              return;
            }
            var y = 110 - index * 56;
            var buttonNode = ensurePanelButton(root, fixed.name, spec.label, y, BTN_W, BTN_H);
            styleMenuSlatButton(buttonNode, spec.label, BTN_W, BTN_H, selected === fixed.world);
            buttonNode.setPosition(0, y, 0);
            // Capture numeric WorldId literally — not loop index.
            var worldId = fixed.world;
            _this2.bindReliableClick(buttonNode, function () {
              return _this2.onWorldPressed(worldId);
            });
          });
          var next = ensurePanelButton(root, 'NextButton', this.nextLabel, -90, BTN_W, BTN_H);
          styleMenuSlatButton(next, this.nextLabel, BTN_W, BTN_H, selected != null);
          next.setPosition(0, -90, 0);
          this.bindReliableClick(next, function () {
            return _this2.onNextPressed();
          });
          if (this.statusLabel) {
            this.statusLabel.string = selected ? "" + this.selectedPrefix + this.logic.getWorldLabel(selected) + " \u2014 [\uB2E4\uC74C]\uC744 \uB204\uB974\uC2ED\uC2DC\uC624." : '세계를 선택한 뒤 [다음]을 누르십시오.';
          }
        };
        _proto.buildModeButtons = function buildModeButtons() {
          var _this$buttonRoot3,
            _this3 = this;
          var root = (_this$buttonRoot3 = this.buttonRoot) != null ? _this$buttonRoot3 : this.node;
          var selected = this.logic.getSelectedWorld();
          var worldName = selected != null ? this.logic.getWorldLabel(selected) : '';
          if (this.statusLabel) {
            this.statusLabel.string = "" + this.selectedPrefix + worldName;
          }
          var confirm = ensurePanelButton(root, 'ConfirmWorldButton', this.confirmLabel, 60, BTN_W, BTN_H);
          styleMenuSlatButton(confirm, this.confirmLabel, BTN_W, BTN_H, true);
          confirm.setPosition(0, 60, 0);
          this.bindReliableClick(confirm, function () {
            return _this3.onConfirmPressed();
          });
          var cont = ensurePanelButton(root, 'ContinueButton', this.continueLabel, 0, BTN_W, BTN_H);
          styleMenuSlatButton(cont, this.continueLabel, BTN_W, BTN_H, this.hasAutosave);
          cont.setPosition(0, 0, 0);
          this.bindReliableClick(cont, function () {
            return _this3.onContinuePressed();
          });
          var back = ensurePanelButton(root, 'BackButton', this.backLabel, -60, BTN_W, BTN_H);
          styleMenuSlatButton(back, this.backLabel, BTN_W, BTN_H, false);
          back.setPosition(0, -60, 0);
          this.bindReliableClick(back, function () {
            return _this3.onBackPressed();
          });
        }

        /**
         * Press-target must equal release target; collapses TOUCH_END+MOUSE_UP duplicates.
         * Never emits WorldSelected from world buttons.
         */;
        _proto.bindReliableClick = function bindReliableClick(node, handler) {
          var _MOUSE_DOWN,
            _MOUSE_UP,
            _this4 = this;
          var mouseDown = (_MOUSE_DOWN = Node.EventType.MOUSE_DOWN) != null ? _MOUSE_DOWN : 'mouse-down';
          var mouseUp = (_MOUSE_UP = Node.EventType.MOUSE_UP) != null ? _MOUSE_UP : 'mouse-up';
          var clearPress = function clearPress() {
            if (_this4.pressedNode === node) {
              _this4.pressedNode = null;
            }
          };
          var onDown = function onDown() {
            _this4.pressedNode = node;
          };
          var onUp = function onUp() {
            var _this4$lastFireAt$get;
            if (_this4.pressedNode !== node) {
              clearPress();
              return;
            }
            clearPress();
            var key = node.name;
            var now = Date.now();
            var prev = (_this4$lastFireAt$get = _this4.lastFireAt.get(key)) != null ? _this4$lastFireAt$get : 0;
            if (now - prev < 300) {
              return;
            }
            _this4.lastFireAt.set(key, now);
            handler();
          };
          node.off(Node.EventType.TOUCH_START);
          node.off(Node.EventType.TOUCH_END);
          node.off(Node.EventType.TOUCH_CANCEL);
          node.off(mouseDown);
          node.off(mouseUp);
          node.on(Node.EventType.TOUCH_START, onDown, this);
          node.on(Node.EventType.TOUCH_END, onUp, this);
          node.on(Node.EventType.TOUCH_CANCEL, clearPress, this);
          node.on(mouseDown, onDown, this);
          node.on(mouseUp, onUp, this);
        };
        _proto.onWorldPressed = function onWorldPressed(world) {
          var _this$buttonRoot4;
          // Highlight only — never emit / never load Map.
          this.logic.selectWorld(world);
          var root = (_this$buttonRoot4 = this.buttonRoot) != null ? _this$buttonRoot4 : this.node;
          var specs = this.logic.listButtons();
          WORLD_BUTTONS.forEach(function (fixed) {
            var spec = specs.find(function (s) {
              return s.world === fixed.world;
            });
            var btn = root.getChildByName(fixed.name);
            if (btn && spec) {
              styleMenuSlatButton(btn, spec.label, BTN_W, BTN_H, fixed.world === world);
            }
          });
          var next = root.getChildByName('NextButton');
          if (next) {
            styleMenuSlatButton(next, this.nextLabel, BTN_W, BTN_H, true);
          }
          if (this.statusLabel) {
            this.statusLabel.string = "" + this.selectedPrefix + this.logic.getWorldLabel(world) + " \u2014 [\uB2E4\uC74C]\uC744 \uB204\uB974\uC2ED\uC2DC\uC624.";
          }
        };
        _proto.onNextPressed = function onNextPressed() {
          if (!this.logic.goModePhase()) {
            if (this.statusLabel) {
              this.statusLabel.string = this.confirmNeedSelect;
            }
            return;
          }
          this.renderPhase();
        };
        _proto.onBackPressed = function onBackPressed() {
          this.logic.backToWorldPhase();
          this.renderPhase();
        };
        _proto.onConfirmPressed = function onConfirmPressed() {
          if (this.logic.getPhase() !== 'mode') {
            if (this.statusLabel) {
              this.statusLabel.string = '세계를 고른 뒤 [다음]을 누르십시오.';
            }
            return;
          }
          if (!this.logic.getSelectedWorld()) {
            if (this.statusLabel) {
              this.statusLabel.string = this.confirmNeedSelect;
            }
            return;
          }
          if (!this.logic.confirmSelection()) {
            if (this.statusLabel) {
              this.statusLabel.string = this.confirmNeedSelect;
            }
            return;
          }
        };
        _proto.onContinuePressed = function onContinuePressed() {
          if (this.logic.getPhase() !== 'mode') {
            return;
          }
          if (!this.hasAutosave) {
            if (this.statusLabel) {
              this.statusLabel.string = this.continueMissing;
            }
            return;
          }
          EventBus.emit(GameEvents.ContinueAutosave);
        };
        _proto.getLogic = function getLogic() {
          return this.logic;
        };
        return WorldSelectScene;
      }(Component), (_descriptor = _applyDecoratedDescriptor(_class2.prototype, "buttonRoot", [_dec2], {
        configurable: true,
        enumerable: true,
        writable: true,
        initializer: function initializer() {
          return null;
        }
      }), _descriptor2 = _applyDecoratedDescriptor(_class2.prototype, "titleLabel", [_dec3], {
        configurable: true,
        enumerable: true,
        writable: true,
        initializer: function initializer() {
          return null;
        }
      }), _descriptor3 = _applyDecoratedDescriptor(_class2.prototype, "statusLabel", [_dec4], {
        configurable: true,
        enumerable: true,
        writable: true,
        initializer: function initializer() {
          return null;
        }
      })), _class2)) || _class));

      /** Scene JSON may drop custom components on CLI build — attach at runtime. */
      function attachWorldSelectIfNeeded() {
        void GameBootstrap.start();
        var scene = director.getScene();
        if (!scene || scene.name !== 'WorldSelect') {
          return;
        }
        GameBootstrap.resetOpenGuard();
        var canvas = scene.getChildByName('Canvas');
        if (canvas && !canvas.getComponent(WorldSelectScene)) {
          canvas.addComponent(WorldSelectScene);
        }
      }
      director.on(Director.EVENT_AFTER_SCENE_LAUNCH, attachWorldSelectIfNeeded);
      attachWorldSelectIfNeeded();
      cclegacy._RF.pop();
    }
  };
});

(function(r) {
  r('virtual:///prerequisite-imports/main', 'chunks:///_virtual/main'); 
})(function(mid, cid) {
    System.register(mid, [cid], function (_export, _context) {
    return {
        setters: [function(_m) {
            var _exportObj = {};

            for (var _key in _m) {
              if (_key !== "default" && _key !== "__esModule") _exportObj[_key] = _m[_key];
            }
      
            _export(_exportObj);
        }],
        execute: function () { }
    };
    });
});