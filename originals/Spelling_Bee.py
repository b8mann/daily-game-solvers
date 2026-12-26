import requests, time

def solve_spelling_bee_oneliner(ltrs, word_list_url,panagram,word_len):
    return sorted([word for word in [word.strip().lower() for word in requests.get(word_list_url).text.splitlines()]
                   if ltrs[0] in word and len(word) > word_len 
                   and (panagram and all(char in ltrs for char in word) 
                        and all(char in word for char in ltrs) 
                        or not panagram 
                        and all(char in ltrs for char in word))],
                  key=len)
"""
print(*solve_spelling_bee_oneliner(input("Give ltrs with center letter first:\n")
                                   ,"https://raw.githubusercontent.com/redbo/scrabble/master/dictionary.txt"
                                   ,int(input("Panagram? 0 or 1:\n"))
                                   ,5)
      ,sep="\n")
"""
def main():
    def word_scorer(w):
        if len(w)==4:
            return 1
        elif w in panagrams:
            return len(w)+7
        else:
            return len(w)
    ltrs = input("Give 7 letters with center letter first:\n")
    hex_ltrs = f'  {ltrs[1]}  \n{ltrs[2]}   {ltrs[3]}\n  {ltrs[0]}  \n{ltrs[4]}   {ltrs[5]}\n  {ltrs[6]}  \n'
    url = "https://raw.githubusercontent.com/redbo/scrabble/master/dictionary.txt"
    a = input("y for 4 letter words, anything else otherwise: ")
    words = solve_spelling_bee_oneliner(ltrs,url,0,3 if a=='y' else 4)
    panagrams = solve_spelling_bee_oneliner(ltrs,url,1,3 if a=='y' else 4)
    total_score = sum(word_scorer(w) for w in words)
    curr_score,inp,guessed,start_time = 0,'',[],time.time()
    while inp!='0':
        current_time = time.time() - start_time
        print('------------------------------------------')
        print(f"Possible points left -> {total_score-curr_score}\nCurrent score -> {curr_score} pts\
                \nPanagrams left -> {len(panagrams)}\
                \nTime elapsed -> {int(current_time // 60)} min {int(current_time % 60)} seconds\
                \nGuessed words:")
        print(*sorted(guessed), sep=", ")
        print(hex_ltrs)
        inp = input("Type word, 0 to end: ").lower()
        if inp in words:
            curr_score+=word_scorer(inp)
            print(f"{inp} -> {word_scorer(inp)} points")
            words.remove(inp)
            if inp in panagrams: 
                panagrams.remove(inp)
                inp = "\x1B[3m" + inp + "\x1B[0m"
            guessed.append(inp)
        elif inp!='0':
            print("Too short, Not in word list or Guessed already")
    current_time = time.time() - start_time
    print(f"Final score -> {curr_score}\
            \nTotal time elapsed -> {int(current_time // 60)} min {int(current_time % 60)} seconds\
            \nWhat you missed:")
    print(*words,sep="\n")
    print("Panagrams left->",panagrams)
        
if __name__=='__main__':
    print(main())