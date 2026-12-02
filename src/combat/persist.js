(function (RPG) {
  'use strict';

  // Converte o estado em linhas das tabelas de combate (docs/MODELO_DE_DADOS.md).
  const combat = (RPG.combat = RPG.combat || {});

  function toTables(state) {
    const enc = state.id;
    const participant = (pid) => `${enc}:${pid}`;
    const list = Object.values(state.participants);
    return {
      combat_encounters: [{
        id: enc,
        name: state.name,
        status: state.status,
        current_turn: state.turnIndex,
        current_round: state.round,
        map_id: state.map.id,
        state: structuredClone(state),
        updated_at: state.updated_at,
      }],
      combat_participants: list.map((p) => ({
        id: participant(p.id),
        encounter_id: enc,
        character_id: p.character_id,
        initiative: p.initiative.total,
        position_x: p.x,
        position_y: p.y,
        current_hp: p.hp,
        status: p.status,
      })),
      combat_logs: state.log.map((l) => ({
        id: `${enc}:${l.id}`,
        encounter_id: enc,
        character_id: l.pid,
        round: l.round,
        action_type: l.action_type,
        action_description: l.text,
        dice_result: l.dice_result,
        damage: l.damage,
        timestamp: l.timestamp,
      })),
      participant_conditions: list.flatMap((p) => p.conditions.map((c, i) => ({
        id: `${enc}:${p.id}:${c.id}:${i}`,
        encounter_id: enc,
        participant_id: participant(p.id),
        condition_id: c.id,
        source_participant_id: c.source_pid ? participant(c.source_pid) : null,
        expires: c.expires ? structuredClone(c.expires) : null,
      }))),
      active_effects: list.flatMap((p) => p.effects.map((e) => ({
        id: `${enc}:${e.id}`,
        encounter_id: enc,
        participant_id: participant(p.id),
        key: e.key,
        source_participant_id: e.source_pid ? participant(e.source_pid) : null,
        concentration: e.concentration,
        data: structuredClone(e.data),
        expires: e.expires ? structuredClone(e.expires) : null,
      }))),
      dice_rolls: state.rolls.map((r) => ({
        id: `${enc}:${r.id}`,
        encounter_id: enc,
        character_id: r.pid,
        context: r.context,
        expression: r.expression,
        dice: structuredClone(r.dice),
        modifier: r.modifier,
        total: r.total,
        timestamp: r.timestamp,
      })),
    };
  }

  combat.persist = { toTables };
})(globalThis.RPG = globalThis.RPG || {});
