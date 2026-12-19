import {schema} from './schema.mjs';

export function bindDatabase(client){
  function translate(r){return {results:r.rows,meta:{changes:r.rowsAffected}};}
  return {
    prepare(sql){
      return {bind(...args){
        const statement={sql,args};
        return {statement,async first(){return (await client.execute(statement)).rows[0]??null;},
          async all(){return translate(await client.execute(statement));},
          async run(){return translate(await client.execute(statement));}};
      }};
    },
    async batch(statements){return (await client.batch(statements.map(s=>s.statement),'write')).map(translate);},
  };
}
export async function migrate(client){
  await client.batch(schema,'write');
}
