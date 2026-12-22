// Gente inventada: nomes de jogador, técnico, empresário, imprensa e patrocínio.
// Tudo sai da combinação das listas daqui; BLOCKED barra o que coincidir com
// jogador ou técnico conhecido.
import { pick, chance } from './rng.js';

const words = (s) => s.trim().split(/\s*,\s*/);

const FIRST = words(`Adailton, Adelmo, Alan, Anderson, André, Antônio, Arlindo, Arthur, Augusto, Benício, Benedito, Bernardo, Breno, Bruno, Caíque,
Caio, Carlos, Cássio Murilo, César, Cícero, Cláudio, Cleiton, Daniel, Davi, Diego, Diogo, Douglas, Edmilson José, Eduardo, Elias, Eliseu, Elton, Emanuel, Enzo, Erick,
Estevão Luís, Eudes, Ezequiel, Fabiano, Fábio, Fabrício, Felipe, Fernando, Flávio, Francisco, Gabriel, Geraldo, Getúlio, Gilson, Giovani, Guilherme,
Gustavo, Heitor, Hélio, Henrique, Hugo, Iago, Ian, Igor, Isaac, Isaías, Ítalo, Ivan, Jacó, Jean, Jeferson, Jeremias, João, João Pedro, João Vitor, Joaquim,
Joel, Jonas, Jonathan, Jorge, José, Josué, Juliano, Júlio, Kaique, Kauã, Kauê, Laerte, Lázaro, Leandro, Leonardo, Levi, Lorenzo, Lourenço, Luan, Lucas, Luciano,
Luís, Marcelino, Márcio, Marcos, Mateus, Maurício, Messias, Miguel, Moacir, Moisés, Murilo, Natan, Nélio, Nícolas, Noé, Orlando, Otávio, Pablo, Patrick, Paulo, Pedro,
Percival, Rafael, Ramon, Raul, Reginaldo, Renan, Renato, Ricardo, Robson, Rodrigo, Rogério, Rômulo, Ruan, Samuel, Sandro, Saulo, Sebastião, Sérgio, Severino,
Sidnei, Silas, Tales, Thiago, Tiago, Tomás, Ubiratan, Ulisses, Valdir, Vagner, Valter, Vicente, Victor, Vinícius, Vítor, Wallace, Wellington, Wesley, Willian, Yago, Yuri, Zacarias`);

const LAST = words(`Abreu, Aguiar, Alencar, Almeida, Amaral, Amorim, Andrade, Antunes, Aragão, Araújo, Assunção, Azevedo, Barcelos, Bastos, Batista, Bezerra, Bittencourt, Borges,
Brandão, Brito, Bueno, Camargo, Cardoso, Carneiro, Carvalho, Castilho, Castro, Cavalcante, Chagas, Coelho, Cordeiro, Correia, Cunha, Dantas, Dias, Domingues, Dornelas,
Duarte, Esteves, Fagundes, Farias, Ferraz, Figueiredo, Fonseca, Fontes, Fortunato, Frazão, Freitas, Furtado, Galvão, Garcia, Godoy, Gomes, Goulart, Gouveia, Guedes,
Lacerda, Leal, Leão, Leite, Lemos, Lima, Linhares, Lins, Lobato, Macedo, Machado, Maciel, Maia, Marinho, Marques, Martins, Matos, Medeiros, Melo, Mendes, Menezes, Mesquita,
Monteiro, Moraes, Moreira, Mota, Moura, Muniz, Nóbrega, Nogueira, Novaes, Nunes, Pacheco, Paiva, Passos, Peixoto, Pereira, Pessoa, Pimentel, Pinheiro, Pires, Porto, Prado,
Quadros, Queiroz, Rabelo, Ramalho, Rangel, Rezende, Rocha, Sales, Sampaio, Saraiva, Seabra, Severo, Siqueira, Soares, Tavares, Teixeira, Teles, Toledo, Trindade, Valadares, Valente,
Vargas, Vasconcelos, Viana, Vieira, Vilela, Xavier, Zanetti Prado`);

const NICK = words(`Pipoca, Foguinho, Tijolo, Cabeleira, Bigodinho, Paçoca, Sorriso, Canela, Mosquito, Rojão, Faísca, Lamparina, Sabonete, Chinelo, Farofa, Macaxeira, Quindim, Cuscuz,
Bodoque, Estilingue, Peteca, Pião, Buscapé, Grilo, Gafanhoto, Calango, Preá, Quati, Sagui, Cutia, Bem-te-vi, Curió, Pardal, Zangão, Marimbondo, Mamute, Guindaste, Poste, Girafa,
Palito, Varapau, Miudinho, Batatinha, Jiló, Quiabo, Pimentinha, Relógio, Sacristão, Carteiro, Pedreiro, Padeiro, Leiteiro, Motorista, Delegado, Juca Vento, Zequinha Bala, Tonho Mola,
Chico Rasteira, Nandinho, Beto Lombada, Lelê, Quinzinho, Totonho, Bastiãozinho, Zé do Morro, Mané Cerca, Bolacha, Biscoito, Caramelo, Cocada, Goiaba, Jabuticaba, Umbuzeiro, Pequi,
Tamborim, Cavaquinho, Pandeiro, Reco-Reco, Agogô, Sanfona, Cachimbo, Lampião de Gás, Botina, Alpargata, Suspensório, Paletó, Gravatinha, Cartola Furada, Boné, Mochila, Caderno,
Borracha, Apontador, Maçaneta, Dobradiça, Cadeado, Ferrolho, Manivela, Catraca, Carretel, Novelo, Agulha, Alfinete, Dedal, Barbante, Pirulito, Algodão-doce, Picolé, Rapa do Tacho,
Meia-noite, Domingueira, Segunda-feira, Feriado, Trovoada, Garoa, Chuvisco, Mormaço, Vendaval, Redemoinho, Aguaceiro, Cascalho, Brita, Betoneira, Andaime, Marreta, Formão, Serrote,
Lombriga, Minhocuçu, Sapinho, Perereca, Jacarezinho, Lambari, Traíra, Dourado, Pintado, Bagre, Piaba, Cavalinho, Potro, Jegue, Bodinho, Cabrito, Pintinho, Frangote, Marreco`);

// Jogadores e técnicos conhecidos: nome completo, nome de camisa ou apelido.
const REAL = words(`Pelé, Garrincha, Zico, Romário, Bebeto, Ronaldo, Ronaldinho, Ronaldinho Gaúcho, Rivaldo, Kaká, Neymar, Cafu, Dida, Taffarel, Dunga, Tostão, Gérson, Jairzinho, Rivellino,
Rivelino, Careca, Júnior, Müller, Raí, Edmundo, Adriano, Robinho, Hulk, Fred, Ganso, Marcelo, Vinícius Júnior, Vini Jr, Rodrygo, Rodrigo Goes, Endrick, Casemiro, Alisson, Alisson Becker, Ederson, Marquinhos,
Éder Militão, Militão, Paquetá, Lucas Paquetá, Richarlison, Raphinha, Antony, Martinelli, Gabriel Martinelli, Savinho, Estêvão, Estevão, Estevão Willian, Bruno Guimarães, Danilo, Alex Sandro, Daniel Alves, Dani Alves,
Thiago Silva, Tiago Silva, David Luiz, Miranda, Oscar, Willian, Paulinho, Fernandinho, Luiz Gustavo, Luís Gustavo, Júlio César, Júlio Baptista, Júlio Batista, Maicon, Lúcio, Juan, Gilberto Silva, Elano, Kléberson, Edílson,
Denílson, Luizão, Vampeta, Roque Júnior, Belletti, Rogério Ceni, Marcos, Roberto Carlos, César Sampaio, Mauro Silva, Zinho, Mazinho, Branco, Aldair, Ricardo Rocha, Ricardo Gomes, Márcio Santos, Jorginho, Leonardo, Viola,
Gilmar, Djalma Santos, Nilton Santos, Bellini, Orlando, Zito, Didi, Vavá, Zagallo, Zagalo, Mário Zagallo, Pepe, Coutinho, Philippe Coutinho, Felipe Coutinho, Clodoaldo, Everaldo, Brito, Piazza, Carlos Alberto, Carlos Alberto Torres,
Félix, Leão, Émerson Leão, Emerson Leão, Falcão, Paulo Roberto Falcão, Sócrates, Cerezo, Toninho Cerezo, Éder, Éder Aleixo, Serginho, Serginho Chulapa, Reinaldo, Roberto Dinamite, Oscar Bernardi, Luizinho, Leandro, Waldir Peres, Valdir Peres,
Josimar, Edinho, Alemão, Elzo, Casagrande, Mirandinha, Evair, Edílio, Dener, Djalminha, Alex, Alex de Souza, Marcelinho Carioca, Marcelinho Paraíba, Juninho, Juninho Pernambucano, Juninho Paulista, Felipe Melo, Fábio, Cássio, Diego Alves,
Diego Souza, Diego Ribas, Diego Tardelli, Diego Costa, Renato Gaúcho, Renato Augusto, Lucas Moura, Lucas Leiva, Lucas Lima, Luan, Everton Ribeiro, Everton Cebolinha, Cebolinha, Bruno Henrique, Gabriel Barbosa, Gabigol,
Gabriel Jesus, Gabriel Magalhães, Gabriel Pereira, Pedro, Pedro Guilherme, Arrascaeta, Gerson, Rodrigo Caio, Filipe Luís, Felipe Luís, Renan Lodi, Arthur, Arthur Melo, Artur, Weverton, Dudu, Rony, Raphael Veiga, Rafael Veiga, Gustavo Scarpa,
Gustavo Gómez, Murilo Cerqueira, Zé Rafael, Endrick Felipe, João Félix, João Gomes, João Pedro, João Cancelo, João Neves, Joao Pedro Junqueira, Matheus Cunha, Mateus Cunha, Matheus Pereira, Mateus Pereira, Matheus Nunes, Matheus Henrique, Douglas Costa,
Douglas Luiz, Douglas Santos, Andreas Pereira, André Santos, André Dias, André Lima, Luiz Henrique, Luís Henrique, Igor Jesus, Igor Thiago, Vitor Roque, Vítor Roque, Yuri Alberto, Rodrigo Garro, Memphis, Hugo Souza, Bento, Lucas Perri, Fabrício Bruno, Wesley,
Wesley França, Vanderson, Carlos Augusto, Murillo, Léo Ortiz, Alexsandro, Guilherme Arana, Caio Henrique, Thiago Neves, Thiago Ribeiro, Thiago Motta, Thiago Alcântara, Rafael Alcântara, Rafinha, Rafael Sóbis, Rafael Tolói, Fernando Prass, Fernando Diniz, Fernando Torres,
Diego Forlán, Diego Maradona, Maradona, Lionel Messi, Messi, Cristiano Ronaldo, Zidane, Beckham, Mbappé, Haaland, Modric, Iniesta, Xavi, Suárez, Cavani, Batistuta, Riquelme, Tevez, Verón, Crespo, Aimar, Di María, Dybala, Lautaro, Valderrama, Higuita, Asprilla,
Falcao, James, Figo, Eusébio, Rui Costa, Deco, Pauleta, Nani, Quaresma, Bernardo Silva, Bruno Fernandes, Bruno Alves, Rúben Dias, Ruben Dias, Diogo Jota, Diogo Costa, Diogo Dalot, Pedro Neto, Nuno Mendes, Vitinha, Rafael Leão, Raul Meireles, Ricardo Carvalho, Ricardo Pereira,
Ricardo Quaresma, Ricardo Oliveira, Ricardinho, André Gomes, André Silva, José Fonte, Paulo Sousa, Paulo Ferreira, Paulo Nunes, Paulo Henrique Ganso, Paulo César Caju, Renato Sanches, Danilo Pereira, Fábio Coentrão, Fábio Carvalho, Fábio Aurélio, Fábio Santos, Fábio Luciano, Ivan Zamorano,
Tite, Dorival, Dorival Júnior, Abel Ferreira, Abel Braga, Jorge Jesus, Mano Menezes, Vanderlei Luxemburgo, Luxemburgo, Muricy, Muricy Ramalho, Felipão, Luiz Felipe Scolari, Telê, Telê Santana, Parreira, Carlos Alberto Parreira, Cuca, Joel Santana, Levir Culpi, Oswaldo de Oliveira,
Renato Portaluppi, Vagner Mancini, Vagner Love, Wagner Love, Jair Ventura, Rogério Micale, Sebastião Lazaroni, Cláudio Coutinho, Cláudio Taffarel, Paulo Autuori, Paulo César Carpegiani, Antônio Lopes, Ney Franco, Marcelo Oliveira, Marcelo Vieira, Marcelo Moreno, Marcelo Gallardo, Marcos Assunção,
Marcos Rocha, Marcos Leonardo, Marcos Braz, Marcos Paulo, Marcos Antônio, Júlio Sérgio, Bruno Viana, Bruno Rodrigues, Bruno Peres, Bruno Lage, Lucas Beraldo, Lucas Veríssimo, Lucas Silva, Lucas Pratto, Lucas Evangelista, Lucas Piazón, Rodrigo Moledo, Rodrigo Dourado, Rodrigo Nestor, Rodrigo Moreno,
Rodrigo Tabata, Rafael Carioca, Rafael Cabral, Rafael Moura, Rafael Borré, Rafael Márquez, Rafael Marques, Rafael Navarro, Gabriel Batistuta, Gabriel Paulista, Gabriel Menino, Gabriel Pec, Gabriel Pirani, Gabriel Milito, Gabriel Paulo, Gabriel Heinze, Pedro Rocha, Pedro Raul, Pedro Geromel, Pedro Porro,
Pablo Marí, Pablo Aimar, Pablo Felipe, Pablo Forlán, Leonardo Bonucci, Leonardo Moura, Leonardo Silva, Leandro Damião, Leandro Castán, Leandro Paredes, Leandro Trossard, Leandro Guerreiro, Luciano Neves, Luciano Spalletti, Gustavo Henrique, Gustavo Cuéllar, Gustavo Nery, Otávio, Otávio Edmilson, Jonas,
Jonas Gonçalves, Jonathan Calleri, Jean Lucas, Jean Pyerre, Jean Mota, Jean Chera, Igor Rabello, Igor Coronado, Igor Gomes, Yago Pikachu, Iago Falque, Iago Aspas, Iago Borduchi, Alan Patrick, Alan Franco, Alan Kardec, Anderson, Anderson Talisca, Anderson Polga, Anderson Martins, Ramon Menezes, Ramon Díaz,
Ramires, Renan Oliveira, Renan Ribeiro, Renan Zanelli, Hélio dos Anjos, Hélio Sousa, Caio Ribeiro, Caio Paulista, Caio Júnior, Caio Alexandre, Elias, Elias Trindade, Emerson Royal, Emerson Palmieri, Emerson Sheik, Emerson Ferreira, Moisés, Moisés Lima, Patrick, Patrick de Paula, Tiago Nunes, Tiago Volpi, Tiago Leifert,
Thiago Galhardo, Thiago Almada, Thiago Santos, Thiago Heleno, Thiago Maia, Thiago Mendes, Vítor Pereira, Vitor Pereira, Vitor Hugo, Victor Bagy, Victor Andrade, Victor Cantillo, Victor Hugo, Victor Luis, Vinícius Araújo, Vinícius Souza, Vinícius Tobias, Wallace Reis, Wellington Nem, Wellington Paulista,
Wellington Rato, Wellington Silva, Wellington Monteiro, Willian Arão, Willian Bigode, Bigode, Willian José, Willian Pacho, Willian Farias, Samuel Lino, Samuel Xavier, Samuel Santos, Rômulo Borges, Raul Gustavo, Raul Plassmann, Raul Bobadilla, Orlando Peçanha, Henrique Dourado, Henrique Lordelo, Henrique Pereira, Hugo Moura, Hugo Leal, Isaac Cuenca, Ítalo Ferreira,
Joel Campbell, Jorge Wagner, Jorge Henrique, Jorge Mendonça, Jorge Mendes, José Mourinho, José Sosa, José Roberto Guimarães, Juliano Belletti, Kauã Elias, Kauê Moreira, Natan Bernardo, Nícolas Careca, Luan Garcia, Luan Cândido, Luan Guilherme, Luan Peres, Luan Vieira, Ricardo Goulart, Ricardo Mathias, Ricardo Teixeira,
Guilherme Andrade, Fernando Henrique, Fernando Reges, Fernando Sobral, Fernando Couto, Fernando Morientes, Francisco Conceição, Fabiano Eller, Flávio Conceição, Flávio Minuano, Fabrício Bastos, Felipe Anderson, Felipe Vizeu, Felipe Augusto, Felipe Azevedo, Felipe Jonatan, Felipe Caicedo, Felipe Alves, Augusto Recife,
Eduardo Vargas, Eduardo Sasha, Eduardo Camavinga, Eduardo Costa, Eduardo da Silva, Eduardo Barroca, Eduardo Baptista, Daniel Carvalho, Daniel Passarella, Davi Araújo, Davi Neres, David Neres, Carlos Sánchez, Carlos Tevez, Carlos Germano, Carlos Eduardo, Carlos Miguel, Carlos Queiroz, Carlos Casemiro, Diego Lugano, Diego Cavalieri,
Diego Godín, Diego Aguirre, Diego Cocca, Diego Pituca, Diego Simeone, Rogério Lourenço, Romulo, Rômulo, Sandro Goiano, Sandro Mazzola, Sandro Meira Ricci, Sérgio Ramos, Sérgio Conceição, Sérgio Oliveira, Sérgio Soares, Sérgio Canales, Sérgio Agüero, Hernanes, Kerlon, Lulinha, Keirrison, Nenê, Magrão, Dentinho, Formiga, Marta, Cristiane, Cacau,
Baiano, Tupãzinho, Biro-Biro, Neto, Cicinho, Kléber, Gladiador, Obina, Souza, Magno Alves, Túlio, Túlio Maravilha, Donizete, Donizete Pantera, Ailton, Aílton, Amoroso, Sonny Anderson, Mário Jardel, Jardel, França, Dodô, Washington, Deivid, Liédson, Vágner Love, Nilmar, Jô, Pato, Alexandre Pato, Tcheco, Marquinho, Canhoteiro, Friedenreich,
Leônidas, Leônidas da Silva, Domingos da Guia, Ademir da Guia, Ademir de Menezes, Zizinho, Heleno, Heleno de Freitas, Barbosa, Barbosa Moacir, Moacir Barbosa, Castilho, Castilho José, Ubirajara, Manga, Mauro Ramos, Mengálvio, Dorval, Quarentinha, Dirceu Lopes, Dirceu, Nelinho, Marinho Chagas, Marinho Peres, Marinho, Luís Pereira, Luís Fabiano, Luiz Fabiano, Ézio`);

export const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
export const BLOCKED = new Set(REAL.map(plain));

// Verdadeiro se algum jeito de chamar essa pessoa coincide com gente conhecida.
export function isBlocked({ first, last, nick, name }) {
  if (BLOCKED.has(plain(name)) || BLOCKED.has(plain(`${first} ${last}`))) return true;
  return !!nick && BLOCKED.has(plain(nick));
}

// Sorteia uma pessoa. last: sobrenome já escolhido (elencos iniciais usam os
// nomes do time em data/teams.js). taken: nomes de camisa já em uso.
export function rollName(r, { last = null, taken = null } = {}) {
  for (let i = 0; i < 60; i++) {
    const p = { first: pick(r, FIRST), last: last || pick(r, LAST), nick: null, name: '' };
    const k = r();
    if (last) p.name = last;
    else if (k < 0.3) { p.nick = pick(r, NICK); p.name = p.nick; }
    else if (k < 0.62) p.name = p.last;
    else if (k < 0.72) p.name = p.first;
    else p.name = `${p.first} ${p.last}`;
    if (taken && taken.has(p.name)) { p.nick = null; p.name = `${p.first} ${p.last}`; }
    if (isBlocked(p) || (taken && taken.has(p.name))) continue;
    return p;
  }
  // Mundo cheio de xarás: dois sobrenomes resolvem.
  const first = pick(r, FIRST), l = `${pick(r, LAST)} ${pick(r, LAST)}`;
  return { first, last: l, nick: null, name: `${first} ${l}` };
}

// Nome de quem não joga (técnico, empresário, repórter): sempre nome e sobrenome.
export function rollStaff(r) {
  for (;;) {
    const p = { first: pick(r, FIRST), last: pick(r, LAST) };
    p.name = `${p.first} ${p.last}`;
    if (!isBlocked(p)) return p.name;
  }
}

// Sobrenome de estrangeiro das seleções adversárias: sílabas, para não lembrar ninguém.
const SYL = ['ba', 'ke', 'ro', 'vi', 'tar', 'mo', 'lun', 'des', 'ka', 'rem', 'sol', 'ty', 'gor', 'ni', 'vel', 'du', 'mar', 'zo', 'fen', 'hal', 'jo', 'per', 'qui', 'sa', 'tor', 'um', 'wen', 'yar', 'bri', 'cor'];
export function rollForeign(r) {
  const n = chance(r, 0.6) ? 2 : 3;
  let s = '';
  for (let i = 0; i < n; i++) s += pick(r, SYL);
  if (BLOCKED.has(s)) return rollForeign(r);
  return s[0].toUpperCase() + s.slice(1);
}

export const PRESS = ['Rádio Barranco', 'Gazeta do Alambrado', 'Resenha do Portão 3', 'Tribuna da Geral', 'Rádio Onda Curta', 'Mesa Redonda da Esquina', 'Folha do Escanteio', 'Canal Bate-Pronto'];
export const SPONSORS = ['Guaraná Borbulhante', 'Chuteiras Pé de Vento', 'Colchões Soneca Boa', 'Supermercado Fartura', 'Banco Cofrinho', 'Barbearia Navalha Mansa', 'Tintas Rolo Cheio', 'Biscoitos Dona Migalha', 'Posto Quebra-Mola', 'Farmácia Bom Pulso', 'Telhas Goteira Zero', 'Café Coador de Pano'];
