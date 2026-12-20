// Keep the original Roll only in memory. A chat message may contain a
// deserialized copy, so match all die faces, including discarded dice.
const pending = new Map();
Hooks.on("renderRollResolver", app => {
  const roll = app.roll;
  if (!roll || pending.has(roll)) return;
  pending.set(roll, setTimeout(() => pending.delete(roll), 300000));
});
function faces(roll) {
  return roll.dice.flatMap(d => d.results.map(r => [d.faces, r.result]));
}
Hooks.on("createChatMessage", async (message, options, userId) => {
  if (!pending.size || userId !== game.user.id || !message.isAuthor ||
      !message.visible || !message.isContentVisible || message.blind ||
      !game.dice3d?.showForRoll) return;
  try {
    for (const roll of message.rolls ?? []) {
      const list = faces(roll);
      if (!list.length) continue;
      const key = JSON.stringify(list);
      const original = [...pending.keys()].find(r =>
        r._evaluated && JSON.stringify(faces(r)) === key);
      if (!original) continue;
      clearTimeout(pending.get(original));
      pending.delete(original);
      // Only replay standard numeric dice. Construct evaluated data
      // directly so neither the original nor the copy is ever rolled.
      const terms = list.filter(([f,n]) => [4,6,8,10,12,20,100].includes(f)
        && Number.isInteger(n) && n >= 1 && n <= f)
        .flatMap(([faces,result],i) => [
          ...(i ? [{class:"OperatorTerm",operator:"+",options:{},evaluated:true}] : []),
          {class:"Die",number:1,faces,modifiers:[],options:{},evaluated:true,
           results:[{active:true,result}]}
        ]);
      if (!terms.length) continue;
      const copy = foundry.dice.Roll.fromData({
        class:"Roll",options:{},terms,dice:[],evaluated:true,
        formula:terms.filter(t=>t.faces).map(t=>"1d"+t.faces).join(" + "),
        total:terms.reduce((sum,t)=>sum+(t.results?.[0].result ?? 0),0)
      });
      if (!copy._evaluated || JSON.stringify(faces(copy)) !== key) continue;
      await game.dice3d.showForRoll(copy, game.user, false);
    }
  } catch (error) { console.warn("Manual Dice Replay | Playback failed", error); }
});
